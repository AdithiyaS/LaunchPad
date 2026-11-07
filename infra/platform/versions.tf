terraform {
  required_version = ">= 1.9"

  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = "~> 4.0" }
    random  = { source = "hashicorp/random", version = "~> 3.6" }
  }

  # Remote state and runs in HCP Terraform (free tier). Authentication to Azure uses
  # HCP Terraform dynamic provider credentials (OIDC), so no client secret is stored.
  # Set the organization before `terraform init`, or comment this block out for local state.
  cloud {
    organization = "REPLACE_WITH_HCP_ORG"
    workspaces {
      name = "launchpad-platform"
    }
  }
}

provider "azurerm" {
  features {
    key_vault {
      purge_soft_delete_on_destroy = true # demo-friendly; set false and enable purge protection for real production
    }
  }
}
