variable "prefix" {
  description = "Short prefix for resource names (lowercase letters and digits)."
  type        = string
  default     = "launchpad"
  validation {
    condition     = can(regex("^[a-z][a-z0-9]{2,11}$", var.prefix))
    error_message = "prefix must be 3-12 lowercase letters/digits, starting with a letter."
  }
}

variable "location" {
  description = "Azure region. Pick one where your subscription has vCPU quota."
  type        = string
  default     = "eastus2"
}

variable "github_repository" {
  description = "owner/name of the GitHub repo whose workflows deploy to this platform."
  type        = string
}

variable "node_vm_size" {
  description = "AKS node size. 2 vCPU fits free-trial quotas."
  type        = string
  default     = "Standard_B2s_v2"
}

variable "node_count" {
  type    = number
  default = 1
}

variable "environments" {
  description = "Kubernetes namespaces = GitHub environments."
  type        = list(string)
  default     = ["testing", "production"]
}

variable "apps" {
  description = "Apps to onboard: name => whether it needs an Azure identity (Key Vault / App Configuration access)."
  type        = map(object({ needs_identity = bool }))
  default = {
    readiness-api   = { needs_identity = true }
    readiness-board = { needs_identity = false }
  }
}

variable "enable_managed_postgres" {
  description = "Create Azure Database for PostgreSQL Flexible Server (billable). False = in-cluster Postgres for demos."
  type        = bool
  default     = false
}

variable "tags" {
  type    = map(string)
  default = { project = "launchpad", managed-by = "terraform" }
}
