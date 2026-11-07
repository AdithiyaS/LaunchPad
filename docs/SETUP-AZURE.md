# Set up Azure and GitHub (free-tier friendly)

**Cost guardrails:** use a new Azure free account (spending limit on by default — do not upgrade to pay-as-you-go), one small AKS node, free/basic tiers, and `terraform destroy` when you are done. Managed PostgreSQL is off by default.

## 1. Accounts
- Azure free account · HCP Terraform free organization · Datadog 14-day trial (optional) · GitHub repo.

## 2. Platform
```bash
cd infra/platform
cp terraform.tfvars.example terraform.tfvars   # set github_repository
# set the HCP organization in versions.tf, or remove the cloud block for local state
az login
terraform init && terraform apply
```
If AKS creation fails on quota, change `location` or `node_vm_size`.

## 3. Cluster bootstrap (once)
```bash
az aks get-credentials -g rg-launchpad -n aks-launchpad
kubectl apply -f infra/k8s/namespaces.yaml
kubectl -n testing apply -f infra/k8s/postgres-testing.yaml
```

## 4. GitHub
- **Variables** (Settings → Secrets and variables → Actions): every key in `terraform output github_variables`, plus `READINESS_API_URL` if the API is reachable from runners.
- **Secret:** `READINESS_API_KEY` (from Key Vault secret `readiness-api-keys`).
- **Environments:** `testing`, and `production` with required reviewers.
- **Branch protection on main:** PR reviews, CODEOWNERS, required status checks.
- Fill `keyVault.name`, `tenantId`, client ids and hosts in `apps/*/deploy/values-*.yaml` from `terraform output helm_values`.

## 5. Ship
Push to `main`. Watch the pipeline build, scan, gate-check, deploy to testing, wait for approval, and promote the same digest to production.

## 6. Tear down
```bash
terraform -chdir=infra/platform destroy
```
