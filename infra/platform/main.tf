data "azurerm_client_config" "current" {}

resource "random_string" "suffix" {
  length  = 5
  upper   = false
  special = false
}

locals {
  name = "${var.prefix}${random_string.suffix.result}"
}

resource "azurerm_resource_group" "this" {
  name     = "rg-${var.prefix}"
  location = var.location
  tags     = var.tags
}

# ---------- Container registry ----------
resource "azurerm_container_registry" "this" {
  name                = "acr${local.name}"
  resource_group_name = azurerm_resource_group.this.name
  location            = azurerm_resource_group.this.location
  sku                 = "Basic"
  admin_enabled       = false # pulls use the kubelet identity, pushes use the pipeline's OIDC identity
  tags                = var.tags
}

# ---------- AKS ----------
resource "azurerm_kubernetes_cluster" "this" {
  name                = "aks-${var.prefix}"
  resource_group_name = azurerm_resource_group.this.name
  location            = azurerm_resource_group.this.location
  dns_prefix          = local.name
  sku_tier            = "Free"
  tags                = var.tags

  default_node_pool {
    name                        = "system"
    vm_size                     = var.node_vm_size
    node_count                  = var.node_count
    temporary_name_for_rotation = "tmpsystem"
    upgrade_settings {
      max_surge = "10%"
    }
  }

  identity {
    type = "SystemAssigned"
  }

  # Workload identity: pods exchange a Kubernetes token for an Entra token. No secrets in pods.
  oidc_issuer_enabled       = true
  workload_identity_enabled = true

  # Entra ID auth with Azure RBAC: access is granted per namespace (see role assignments below).
  local_account_disabled = true
  azure_active_directory_role_based_access_control {
    azure_rbac_enabled = true
    tenant_id          = data.azurerm_client_config.current.tenant_id
  }

  network_profile {
    network_plugin    = "azure"
    network_policy    = "azure" # enforces the chart's NetworkPolicy
    load_balancer_sku = "standard"
  }

  key_vault_secrets_provider {
    secret_rotation_enabled = true
  }

  # Managed NGINX ingress (app routing add-on): no extra controller to install or patch.
  web_app_routing {
    dns_zone_ids = []
  }

  automatic_upgrade_channel = "patch"
  node_os_upgrade_channel   = "NodeImage"
}

resource "azurerm_role_assignment" "aks_acr_pull" {
  scope                            = azurerm_container_registry.this.id
  role_definition_name             = "AcrPull"
  principal_id                     = azurerm_kubernetes_cluster.this.kubelet_identity[0].object_id
  skip_service_principal_aad_check = true
}

# ---------- Secrets and configuration ----------
resource "azurerm_key_vault" "this" {
  name                       = "kv-${local.name}"
  resource_group_name        = azurerm_resource_group.this.name
  location                   = azurerm_resource_group.this.location
  tenant_id                  = data.azurerm_client_config.current.tenant_id
  sku_name                   = "standard"
  rbac_authorization_enabled = true
  purge_protection_enabled   = false # demo-friendly; enable for real production
  soft_delete_retention_days = 7
  tags                       = var.tags
}

resource "azurerm_role_assignment" "kv_admin_terraform" {
  scope                = azurerm_key_vault.this.id
  role_definition_name = "Key Vault Secrets Officer"
  principal_id         = data.azurerm_client_config.current.object_id
}

resource "random_password" "db" {
  length  = 32
  special = false
}

resource "random_password" "readiness_api_key" {
  length  = 40
  special = false
}

resource "azurerm_key_vault_secret" "db_password" {
  name         = "db-password"
  value        = random_password.db.result
  key_vault_id = azurerm_key_vault.this.id
  content_type = "password"
  depends_on   = [azurerm_role_assignment.kv_admin_terraform]
}

resource "azurerm_key_vault_secret" "readiness_api_keys" {
  name         = "readiness-api-keys"
  value        = random_password.readiness_api_key.result
  key_vault_id = azurerm_key_vault.this.id
  content_type = "comma-separated api keys"
  depends_on   = [azurerm_role_assignment.kv_admin_terraform]
}

resource "azurerm_app_configuration" "this" {
  name                = "appcs-${local.name}"
  resource_group_name = azurerm_resource_group.this.name
  location            = azurerm_resource_group.this.location
  sku                 = "free"
  local_auth_enabled  = false # Entra ID only
  tags                = var.tags
}

# ---------- Optional managed database ----------
resource "azurerm_postgresql_flexible_server" "this" {
  count                         = var.enable_managed_postgres ? 1 : 0
  name                          = "psql-${local.name}"
  resource_group_name           = azurerm_resource_group.this.name
  location                      = azurerm_resource_group.this.location
  version                       = "16"
  sku_name                      = "B_Standard_B1ms"
  storage_mb                    = 32768
  backup_retention_days         = 7
  administrator_login           = "readiness"
  administrator_password        = random_password.db.result
  public_network_access_enabled = false
  tags                          = var.tags
  lifecycle {
    ignore_changes = [zone]
  }
}

# ---------- Per-app identities ----------
module "app" {
  source   = "../modules/app-onboarding"
  for_each = { for name, cfg in var.apps : name => cfg if cfg.needs_identity }

  app_name             = each.key
  namespaces           = var.environments
  resource_group_name  = azurerm_resource_group.this.name
  location             = azurerm_resource_group.this.location
  oidc_issuer_url      = azurerm_kubernetes_cluster.this.oidc_issuer_url
  key_vault_secret_ids = [azurerm_key_vault_secret.db_password.resource_versionless_id, azurerm_key_vault_secret.readiness_api_keys.resource_versionless_id]
  app_configuration_id = azurerm_app_configuration.this.id
  tags                 = var.tags
}

# ---------- GitHub Actions deployment identity (OIDC, no stored secret) ----------
resource "azurerm_user_assigned_identity" "github" {
  name                = "id-${var.prefix}-github"
  resource_group_name = azurerm_resource_group.this.name
  location            = azurerm_resource_group.this.location
  tags                = var.tags
}

resource "azurerm_federated_identity_credential" "github_env" {
  for_each            = toset(var.environments)
  name                = "github-${each.key}"
  resource_group_name = azurerm_resource_group.this.name
  parent_id           = azurerm_user_assigned_identity.github.id
  audience            = ["api://AzureADTokenExchange"]
  issuer              = "https://token.actions.githubusercontent.com"
  subject             = "repo:${var.github_repository}:environment:${each.key}"
}

resource "azurerm_federated_identity_credential" "github_main" {
  name                = "github-main"
  resource_group_name = azurerm_resource_group.this.name
  parent_id           = azurerm_user_assigned_identity.github.id
  audience            = ["api://AzureADTokenExchange"]
  issuer              = "https://token.actions.githubusercontent.com"
  subject             = "repo:${var.github_repository}:ref:refs/heads/main"
}

resource "azurerm_role_assignment" "github_acr_push" {
  scope                = azurerm_container_registry.this.id
  role_definition_name = "AcrPush"
  principal_id         = azurerm_user_assigned_identity.github.principal_id
}

resource "azurerm_role_assignment" "github_aks_user" {
  scope                = azurerm_kubernetes_cluster.this.id
  role_definition_name = "Azure Kubernetes Service Cluster User Role"
  principal_id         = azurerm_user_assigned_identity.github.principal_id
}

# Deploy rights are scoped to each namespace, not the whole cluster.
resource "azurerm_role_assignment" "github_aks_namespace" {
  for_each             = toset(var.environments)
  scope                = "${azurerm_kubernetes_cluster.this.id}/namespaces/${each.key}"
  role_definition_name = "Azure Kubernetes Service RBAC Admin"
  principal_id         = azurerm_user_assigned_identity.github.principal_id
}
