# LaunchPad

**A release checklist can be green and still be wrong, because the code changed after someone signed off.**

LaunchPad turns a production-readiness checklist into a deploy gate that checks its own proof. Each item (tests, scans, security review, runbook, rollback plan) needs evidence that LaunchPad confirms with GitHub, and each proof is tied to the version of the code it was made for. When the files behind a proof change, that item reopens and the release is blocked until it is proven again.

> Early release. It gates this repository's own two apps. See [what it cannot prove](docs/LIMITS.md) before relying on it.

![LaunchPad demo: a proof reopens when its files change, and the deploy is blocked](docs/images/demo.gif)

## The problem

A team signs off a pen test, then a fix lands in the login code. The checklist still says ✅. Most checklists record *that* someone said yes, not *what code* they said yes to.

LaunchPad asks three questions for every item, every time the pipeline runs:

1. **Is there real proof?** "Done" or a free-text note is refused. A link must be a real GitHub run, an approved pull request or a file in the repository.
2. **Did someone independent sign off?** Approvals must come from a listed approver who did not write the change.
3. **Is the proof still about this code?** If files the item depends on changed since it was proven, it reopens and names the file. Unrelated changes reopen nothing.

Example from a gate report:

```text
What blocks this release
1. Penetration test complete (security-team): src/auth/login.ts changed since this was proven at abc1234.
   Needs sign-off on a merged pull request from an approver who did not write the change.
```

Try it in one minute with [`scripts/demo.sh`](docs/DEMO.md).

## How it works

```mermaid
flowchart LR
  M[launchpad.yaml<br/>owner · areas · approvers · gates + evidence] --> V{gate-check<br/>asks GitHub and Git}
  V -- every item proven for this code --> D[Deploy]
  V -- missing, failed or reopened --> X[Blocked, with the reason ⛔]
  V -. publish .-> R[Readiness API] --> B[Readiness Board]
```

1. **Each app declares its checklist** in `launchpad.yaml`: owner, which files are code, security and infrastructure, who may approve, and the status and evidence of each item. ([schema](spec/launchpad.schema.json))
2. **A shared catalog** defines 23 items, which environments need them, what kind of proof each needs, and which kinds of change reopen it. ([catalog](spec/gate-catalog.json))
3. **The gate-check Action** checks every claim with GitHub and Git, and blocks the deploy unless each required item has proof that holds for the code being released. ([rules](spec/README.md#checking-the-proof))
4. **The Readiness Board** shows every app, what blocks it and why, in plain words. It makes the same decision as the pipeline, because both pass the same [shared test vectors](spec/test-vectors/evaluation.json).
5. **A reference deploy kit** (one reusable workflow, Helm chart and Terraform module) onboards containerized apps. Apps differ only in values.

![Readiness Board](docs/images/board-desktop.png)

## Works with

Any app whose code lives on GitHub and builds in GitHub Actions; the gate needs only Git and the GitHub API. The deploy kit targets containers on Kubernetes. GitHub only for now.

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

## Stacks in this repository

The kit only needs a Dockerfile and a `launchpad.yaml`. Each row is an app built, scanned and gate-checked by the same workflow.

| Stack | App | Notes |
|---|---|---|
| Java 21 · Spring Boot | [readiness-api](apps/readiness-api) | APM via Datadog library injection |
| TypeScript · React · nginx | [readiness-board](apps/readiness-board) | Static site; RUM in the browser |

## Use it in your repo

Add a `launchpad.yaml` at the root of your repository:

```yaml
apiVersion: launchpad.dev/v1
kind: Application
metadata:
  name: my-app
  owner: my-team
  supportOwner: my-oncall
  repository: https://github.com/<you>/<repo>
  dataClassification: internal
spec:
  environments: [testing, production]
  exposure: internal
  areas:                    # which files each kind of proof depends on
    code: [src/**]
    security: [src/auth/**]
  approvers: [<github-login>]
gates:
  - { id: app-scope, status: complete, owner: my-team, evidence: "README.md" }
  - { id: static-analysis, status: complete, owner: my-team,
      evidence: "https://github.com/<you>/<repo>/actions/workflows/codeql.yml", job: "Analyze" }
```

Then put the gate in front of your deploy step:

```yaml
deploy:
  needs: build
  runs-on: ubuntu-latest
  permissions: { contents: read, actions: read, pull-requests: read }
  steps:
    - uses: actions/checkout@v5
      with: { fetch-depth: 0 }            # the gate compares this code with the code each proof was made for
    - uses: AdithiyaS/LaunchPad/actions/gate-check@v0.1.0   # or pin to a commit SHA
      with:
        manifest: launchpad.yaml
        environment: production
    - run: ./deploy.sh                    # runs only if every required gate is proven for this code
```

Gates you leave out count as not started. The [catalog](spec/gate-catalog.json) lists all 23 and what proof each needs. Proof made before `launchpad.yaml` existed counts once your workflow runs again on a commit that has it.

## Quick start (local, no cloud)

```bash
docker compose up --build -d        # Postgres + API + Board on http://localhost:5173
export GITHUB_TOKEN=$(gh auth token) # only needed while the repository is private
make publish-local                  # check the sample manifests and publish the results
make check-manifests                # see which environments each app is ready for
```

Check a manifest before you push (from a clone of the repository):

```bash
node actions/gate-check/dist/cli.js apps/readiness-api/launchpad.yaml production
```

The board opens on the first app. Link straight to one with `http://localhost:5173/#app=readiness-api`.

## Deploy to Azure

> The Azure path is a reference setup. It is linted and validated in CI but has **not been deployed yet**.

See [docs/SETUP-AZURE.md](docs/SETUP-AZURE.md) — designed to run on an Azure free account (one small AKS node, free tiers, `terraform destroy` when done).

## Onboard your app

Five steps: [docs/ONBOARD-A-NEW-APP.md](docs/ONBOARD-A-NEW-APP.md).

## Quality

| Component | Tests |
|---|---|
| gate-check Action | 100 tests: shared vectors, evidence checks against a real Git repository, forged, stale and borrowed evidence, self-approval, schema, report escaping, publish; coverage gate ≥ 90% lines |
| Readiness API | 66 tests: shared vectors, evaluator, catalog, service, API-key filter, MVC contract, Testcontainers PostgreSQL integration |
| Readiness Board | 41 tests: API client, link safety, blockers and plain-language results, shared wording with the gate report, deep links, loading / error / retry flows; coverage gate ≥ 85% lines |

Supply chain: actions pinned to commit SHAs, base images pinned to digests (Renovate), SBOM + provenance on every image, Trivy on every change. CodeQL is configured and starts when the repository is public.

## Limits

LaunchPad confirms that proof exists and is current. It cannot judge whether the work was good, and it relies on GitHub's branch protection. The full list: [docs/LIMITS.md](docs/LIMITS.md).

## Related work

Readiness scorecards, evidence platforms and other open-source readiness checks already exist, and LaunchPad borrows ideas from several. I built it around a gap I noticed: reopening individual sign-offs when the files behind them change. See [docs/LANDSCAPE.md](docs/LANDSCAPE.md).

## License

MIT
