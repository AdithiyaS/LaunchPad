terraform {
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = "~> 4.0" }
  }
}

# One identity per app. Pods get it through Azure Workload Identity: the ServiceAccount
# "<app_name>" in each namespace is federated to this identity. No credentials are issued.
resource "azurerm_user_assigned_identity" "app" {
  name                = "id-${var.app_name}"
  resource_group_name = var.resource_group_name
  location            = var.location
  tags                = var.tags
}

resource "azurerm_federated_identity_credential" "namespace" {
  for_each            = toset(var.namespaces)
  name                = "${var.app_name}-${each.key}"
  resource_group_name = var.resource_group_name
  parent_id           = azurerm_user_assigned_identity.app.id
  audience            = ["api://AzureADTokenExchange"]
  issuer              = var.oidc_issuer_url
  subject             = "system:serviceaccount:${each.key}:${var.app_name}"
}

# Least privilege: read only the specific secrets this app needs.
resource "azurerm_role_assignment" "secret_reader" {
  for_each             = toset(var.key_vault_secret_ids)
  scope                = each.value
  role_definition_name = "Key Vault Secrets User"
  principal_id         = azurerm_user_assigned_identity.app.principal_id
}

resource "azurerm_role_assignment" "app_config_reader" {
  count                = var.app_configuration_id == "" ? 0 : 1
  scope                = var.app_configuration_id
  role_definition_name = "App Configuration Data Reader"
  principal_id         = azurerm_user_assigned_identity.app.principal_id
}
