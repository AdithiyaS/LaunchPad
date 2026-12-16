# Onboard a new app in five steps

LaunchPad needs two things from an app: a **Dockerfile** and a **`launchpad.yaml`**. Language does not matter.

### 1. Write the manifest
Copy `apps/readiness-api/launchpad.yaml` to `apps/<your-app>/launchpad.yaml`. Set `metadata` (name, owner, support owner, data classification), `spec.runtime` (port, health paths), `spec.build` (Dockerfile, test command) `spec.exposure` (internal or public), `spec.areas` (which files are code, security and infrastructure) and `spec.approvers` (GitHub logins who may sign off). Start every gate at `not-started`.

```bash
node actions/gate-check/dist/cli.js apps/<your-app>/launchpad.yaml testing
```

### 2. Make the container production-grade
Non-root user, unprivileged port (≥1024), liveness and readiness endpoints, graceful shutdown on SIGTERM, no secrets baked in.

### 3. Add Helm values
Create `apps/<your-app>/deploy/values.yaml`, `values-testing.yaml`, `values-production.yaml`. Only set what differs from `charts/web-app/values.yaml` — usually ports, probe paths, resources, env and `datadog.injectLanguage`.

### 4. Give it an identity (only if it reads Azure resources)
Add the app to `apps` in `infra/platform/variables.tf` with `needs_identity = true`, list the Key Vault secrets it may read, and `terraform apply`. Put the output client id in `serviceAccount.workloadIdentityClientId`.

### 5. Add the pipeline
Copy `.github/workflows/readiness-api.yml`, change the app name, paths and `toolchain`. Push. The app appears on the Readiness Board after its first gate check.

Then work through the gates: link evidence as you complete each one. [What counts as proof](../spec/README.md#checking-the-proof) depends on the gate. Production deploys unlock when every required gate is cleared.

### Signing off a gate that needs approval
1. Open a pull request that sets the gate to `complete` (or `n/a` with a reason).
2. Set its `evidence` to that pull request's own link, for example `https://github.com/<org>/<repo>/pull/42`.
3. Ask someone in `spec.approvers` who has not committed to the pull request to approve its final version, then merge.

LaunchPad refuses an approval of any other pull request, because approving it did not approve this claim. Skipping a gate works the same way: a gate marked `n/a` stays blocked until the pull request that marked it is approved.
