output "client_id" {
  description = "Set as serviceAccount.workloadIdentityClientId in the app's Helm values."
  value       = azurerm_user_assigned_identity.app.client_id
}

output "principal_id" {
  value = azurerm_user_assigned_identity.app.principal_id
}
