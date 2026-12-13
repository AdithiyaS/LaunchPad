# Runbook

Owner: platform-team · On-call: platform-oncall

## Quick reference

| Task | Command |
|---|---|
| Status | `kubectl -n <env> get deploy,pods -l app.kubernetes.io/part-of=launchpad` |
| Logs (JSON) | `kubectl -n <env> logs deploy/readiness-api --since=15m` |
| Restart | `kubectl -n <env> rollout restart deploy/<app>` |
| Roll back | `helm -n <env> history <app>` then `helm -n <env> rollback <app> <revision>` |
| Health | `kubectl -n <env> port-forward deploy/readiness-api 8081` → `curl localhost:8081/actuator/health/readiness` |

## Symptoms

**Board shows "Could not load apps"**
1. `kubectl -n <env> get pods` — is `readiness-api` Ready?
2. Not ready → check readiness: `db` is in the readiness group, so a database outage takes the pod out of rotation. Check `readiness-postgres` (Testing) or the Flexible Server (Production).
3. Ready but failing → logs, then Datadog APM for the failing endpoint.

**Deploy blocked by the gate check**
Expected behaviour. The job summary lists blocking gates. It also says why: for example, which file changed since a sign-off. Fix the cause or get a new sign-off, update `launchpad.yaml` and re-run. Never bypass the gate by editing the workflow.

**Deploy failed and rolled back**
Helm runs with `--atomic`, so a failed rollout restores the previous release automatically. Inspect with `kubectl -n <env> describe pod` (probe failures, image pull, CSI mount) and `helm -n <env> history <app>`.

**Pod stuck in ContainerCreating**
Usually the Key Vault CSI mount: check `kubectl describe pod` events. Causes: workload identity client id wrong in values, federated credential subject mismatch (`system:serviceaccount:<env>:<app>`), or missing Key Vault role.

## Configuration changes

| Change | Where | How it ships |
|---|---|---|
| Non-secret setting | `apps/<app>/deploy/values-<env>.yaml` | PR → pipeline |
| Secret | Key Vault | Update the secret; CSI rotation picks it up (restart to reload env vars) |
| Rotate the Readiness API key | Key Vault `readiness-api-keys` | Set `old,new` → update GitHub secret `READINESS_API_KEY` → set `new` |

## Backup and restore

- **Production (Flexible Server):** automated backups, 7-day retention, point-in-time restore from the Azure portal or `az postgres flexible-server restore`.
- **Testing (in-cluster):** disposable. Re-publish manifests by re-running the pipelines.
- The database holds only manifests that also live in Git, so Git is the ultimate source of truth.

## Escalation

1. platform-oncall (primary)
2. platform-team lead
3. Azure support (cluster or regional issues)
