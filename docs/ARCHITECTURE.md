# Architecture

```mermaid
flowchart TB
  subgraph GitHub
    REPO[Repository<br/>launchpad.yaml · code · values]
    GHA[GitHub Actions<br/>reusable build / deploy]
    ACT[gate-check Action]
  end
  subgraph Azure["Azure (one resource group)"]
    ACR[(Container Registry)]
    KV[(Key Vault)]
    APPCS[(App Configuration)]
    subgraph AKS["AKS cluster · workload identity · Azure RBAC"]
      ING[App routing ingress<br/>managed NGINX]
      subgraph NS["namespace: testing / production (PSA restricted)"]
        BOARD[readiness-board<br/>nginx-unprivileged]
        API[readiness-api<br/>Spring Boot]
        PG[(PostgreSQL)]
      end
      CSI[Secrets Store CSI]
    end
  end
  DD[Datadog<br/>APM · logs · RUM · synthetics]

  REPO --> GHA --> ACT
  GHA -- OIDC, AcrPush --> ACR
  GHA -- OIDC, namespace-scoped RBAC --> AKS
  ACR -- AcrPull (kubelet) --> AKS
  USER((User)) -- HTTPS --> ING --> BOARD -- /api --> API --> PG
  API -- workload identity --> CSI -- Secrets User (per secret) --> KV
  API -. Data Reader .-> APPCS
  ACT -- X-Api-Key --> API
  API & BOARD -. traces · logs · RUM .-> DD
```

## Trust boundaries

| Boundary | Control |
|---|---|
| Internet → cluster | Only the board is exposed, through the ingress with TLS. The API has no ingress. |
| Pod → pod | NetworkPolicy: default-deny ingress per app; same-namespace and ingress-controller traffic only. |
| Pipeline → Azure | GitHub OIDC federated to a user-assigned identity. No client secrets. Deploy rights are scoped per namespace. |
| Pod → Azure | Azure Workload Identity per app; Key Vault access is granted per secret, not per vault. |
| Pipeline → Readiness API | API key from Key Vault, compared in constant time; writes fail closed if no key is configured. |
| Browser | CSP, `nosniff`, `frame-ancestors 'none'`; evidence links rendered only for http(s) URLs. |

## Dependencies

| App | Depends on | Auth | Failure behaviour |
|---|---|---|---|
| readiness-board | readiness-api (`http://readiness-api`) | none (internal) | Board shows an error with retry; last good data kept on refresh failures |
| readiness-api | PostgreSQL | password from Key Vault | Readiness probe fails (DB in the readiness group), pod leaves rotation, liveness unaffected |
| readiness-api | Key Vault (via CSI) | workload identity | Pod does not start until the secret mounts |
| gate-check Action | readiness-api | API key | Publishing is best-effort; it never changes the gate decision |

## Data

`applications` table: one row per app with the latest manifest stored whole (`manifest_json`), next to what the pipeline found when it checked the evidence (`checks_json`). Gates are re-evaluated on every read against the current catalog, so a catalog change applies to every app immediately. Data classification: **internal** (no personal or sensitive data).

## Environments

| | Testing | Production |
|---|---|---|
| Namespace | `testing` | `production` |
| Replicas | 1 | 2+ (HPA) |
| Approval | automatic on main | GitHub environment reviewers |
| Database | in-cluster PostgreSQL | Azure Database for PostgreSQL (opt-in, billable) |
| Image | built once, by digest | **same digest** as Testing |
