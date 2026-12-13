# LaunchPad — production readiness as code

Most teams track "is this ready for production?" in a spreadsheet. LaunchPad turns that checklist into a **deploy gate**: every release must prove each requirement — tests, scans, load tests, security sign-off, observability, rollback — with an **owner** and **evidence**, or it does not reach production.

It is git-native, stack-agnostic, and built to plug into tools teams already use (GitHub Actions, Azure, Kubernetes, Datadog).

![Readiness Board](docs/images/board-desktop.png)

## How it works

```mermaid
flowchart LR
  M[launchpad.yaml<br/>owner · runtime · gates + evidence] --> B[reusable-build<br/>test · Trivy · SBOM · push by digest]
  B --> G1{gate-check<br/>testing}
  G1 -- ready --> T[Deploy to testing<br/>Helm --atomic]
  G1 -- not ready --> X[Blocked ⛔]
  T --> A[Approval<br/>GitHub environment]
  A --> G2{gate-check<br/>production}
  G2 -- ready --> P[Promote the SAME digest<br/>to production]
  G2 -- not ready --> X
  G1 & G2 -. publish .-> R[Readiness API] --> RB[Readiness Board]
```

1. **Each app declares a contract** — `launchpad.yaml`: who owns it, how it runs, and the status + evidence of every gate. ([schema](spec/launchpad.schema.json))
2. **A shared gate catalog** defines the gates, their categories, which environments require them, and when they apply (e.g. pen testing only for public apps). ([catalog](spec/gate-catalog.json))
3. **The gate-check Action** evaluates the manifest in the pipeline and **blocks the deploy** unless every required gate has proof that holds **for the code being released**. It asks GitHub whether the run really passed and who really approved, and it reopens a gate when the files behind it change. ([rules and limits](spec/README.md#checking-the-proof))
4. **One reusable workflow, one Helm chart, one Terraform module** onboard any app. Apps differ only in values.
5. **The Readiness Board** shows every app, every gate, and what is blocking — the same decision the pipeline makes, because both implementations pass the same [shared test vectors](spec/test-vectors/evaluation.json).

## What's in the repo

| Path | What it is |
|---|---|
| [`spec/`](spec) | The contract: manifest schema, gate catalog, evaluation rules, shared test vectors |
| [`actions/gate-check/`](actions/gate-check) | GitHub Action (TypeScript) that evaluates gates and blocks deploys; also a local CLI |
| [`charts/web-app/`](charts/web-app) | One hardened Helm chart for any HTTP app: probes, HPA, PDB, NetworkPolicy, workload identity, Key Vault CSI, Datadog tags |
| [`.github/workflows/`](.github/workflows) | Reusable build and deploy workflows; per-app pipelines; CodeQL; chart and Terraform checks |
| [`infra/`](infra) | Terraform for AKS, ACR, Key Vault, App Configuration and per-app identities (OIDC, least privilege) |
| [`apps/readiness-api/`](apps/readiness-api) | Java 21 / Spring Boot 4 API that stores manifests and evaluates gates |
| [`apps/readiness-board/`](apps/readiness-board) | React + TypeScript dashboard served by unprivileged nginx |
| [`tests/k6/`](tests/k6) | Load and stress tests that produce evidence for the `load` and `stress` gates |
| [`docs/`](docs) | Architecture, runbook, onboarding guide, design decisions, landscape, AI workflow |

## Proven stacks

The kit only needs a Dockerfile and a `launchpad.yaml`. Each row is an app onboarded through the same workflow and chart.

| Stack | App | Notes |
|---|---|---|
| Java 21 · Spring Boot | [readiness-api](apps/readiness-api) | APM via Datadog library injection |
| TypeScript · React · nginx | [readiness-board](apps/readiness-board) | Static site; RUM in the browser |
| .NET 8 | _planned_ | Same workflow, `toolchain: dotnet` |

## Quick start (local, no cloud)

```bash
docker compose up --build -d        # Postgres + API + Board on http://localhost:5173
export GITHUB_TOKEN=$(gh auth token) # only needed while the repository is private
make publish-local                  # check the sample manifests and publish the results
make check-manifests                # see which environments each app is ready for
```

Check a manifest before you push:

```bash
node actions/gate-check/dist/cli.js apps/readiness-api/launchpad.yaml production
```

## Deploy to Azure

> The Azure path is a reference setup. It is linted and validated in CI but has **not been deployed yet**.

See [docs/SETUP-AZURE.md](docs/SETUP-AZURE.md) — designed to run on an Azure free account (one small AKS node, free tiers, `terraform destroy` when done).

## Onboard your app

Five steps: [docs/ONBOARD-A-NEW-APP.md](docs/ONBOARD-A-NEW-APP.md).

## Quality

| Component | Tests |
|---|---|
| gate-check Action | 81 tests (shared vectors, evidence checks against a real Git repository, forged and stale evidence, schema, report escaping, publish); coverage gate ≥ 90% lines |
| Readiness API | 60 tests: shared vectors, evaluator, catalog, service, API-key filter, MVC contract, Testcontainers PostgreSQL integration |
| Readiness Board | 18 tests: API client, link safety, components, loading / error / retry flows; coverage gate ≥ 85% lines |

Supply chain: actions pinned to commit SHAs, base images pinned to digests (Renovate), SBOM + provenance on every image, Trivy on every change. CodeQL is configured and starts when the repository is public.

## Related work

LaunchPad complements commercial tools rather than replacing them — see [docs/LANDSCAPE.md](docs/LANDSCAPE.md).

## License

MIT
