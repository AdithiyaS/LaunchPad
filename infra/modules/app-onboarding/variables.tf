variable "app_name" {
  description = "App name; must equal metadata.name in launchpad.yaml and the Helm release/ServiceAccount name."
  type        = string
  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,38}[a-z0-9]$", var.app_name))
    error_message = "app_name must match the LaunchPad manifest name pattern."
  }
}

variable "namespaces" {
  description = "Namespaces (environments) the app runs in; one federated credential each."
  type        = list(string)
}

variable "resource_group_name" { type = string }
variable "location" { type = string }

variable "oidc_issuer_url" {
  description = "AKS OIDC issuer URL."
  type        = string
}

variable "key_vault_secret_ids" {
  description = "Versionless ids of the Key Vault secrets this app may read. Access is granted per secret, not per vault."
  type        = list(string)
  default     = []
}

variable "app_configuration_id" {
  description = "App Configuration store the app may read. Empty = none."
  type        = string
  default     = ""
}

variable "tags" {
  type    = map(string)
  default = {}
}
