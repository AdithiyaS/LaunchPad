# Copy these into GitHub repository variables (Settings > Secrets and variables > Actions > Variables)
# and into apps/*/deploy/values-*.yaml. None of them are secrets.
output "github_variables" {
  value = {
    AZURE_CLIENT_ID       = azurerm_user_assigned_identity.github.client_id
    AZURE_TENANT_ID       = data.azurerm_client_config.current.tenant_id
    AZURE_SUBSCRIPTION_ID = data.azurerm_client_config.current.subscription_id
    ACR_NAME              = azurerm_container_registry.this.name
    ACR_LOGIN_SERVER      = azurerm_container_registry.this.login_server
    AKS_RESOURCE_GROUP    = azurerm_resource_group.this.name
    AKS_CLUSTER_NAME      = azurerm_kubernetes_cluster.this.name
  }
}

output "helm_values" {
  value = {
    key_vault_name = azurerm_key_vault.this.name
    tenant_id      = data.azurerm_client_config.current.tenant_id
    app_client_ids = { for name, m in module.app : name => m.client_id }
  }
}
