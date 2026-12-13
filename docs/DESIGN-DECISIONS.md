# Design decisions

### 1. Gate at deploy time, not a daily score
Scorecards measure services over time. LaunchPad decides *this release*: the pipeline refuses to deploy if any required gate is unsatisfied. A scorecard can be ignored; a failed deploy cannot.

### 2. The checklist lives in Git as YAML
Reviewable in PRs, versioned with the code, diffable in audits. Evidence is a link, so the manifest stays small and the proof stays in the system that produced it (CI run, report, ticket).

### 3. One catalog, two implementations, shared test vectors
The decision is made in the pipeline (TypeScript Action) and reported by the API (Java). They must never disagree, so both run `spec/test-vectors/evaluation.json`. Changing a rule means changing the vectors, which breaks both suites until both agree.

### 4. N/A requires a reason; complete requires evidence
Both are checked, not taken on trust (see decision 10). "Done" without proof and "skipped" without justification are the two ways checklists rot. Both are errors, not warnings.

### 5. Build once, promote the digest
The image that passed Testing is the image that ships. Rebuilding per environment can pull different dependencies. Config differs per environment; the artifact never does.

### 6. Stack-agnostic contract
The kit only knows "Dockerfile + manifest". Test commands and SDKs are data. APM uses Datadog library injection, so no app code changes per language.

### 7. No long-lived credentials
GitHub → Azure via OIDC; pods → Azure via workload identity; Key Vault access per secret. Nothing to rotate in GitHub except the Readiness API key, which supports overlapping keys.

### 8. Fail closed, report open
The gate fails the deploy when unsure. Publishing to the Readiness API is best-effort and can never change the gate decision.

### 9. Store the manifest whole, evaluate on read
A catalog change (for example a new gate) applies to every app immediately, without migrations or re-publishing.

### 10. Proof belongs to a version of the code
A green checklist goes stale when the code behind it changes. Each proof is tied to a commit, and a gate reopens only when files it depends on differ from that commit. Comparing file contents, rather than dates, means an unrelated change reopens nothing and a reverted change closes the gate again. The rules are plain file patterns, so every decision can be explained.

**Trade-off:** someone has to describe the areas. Leaving one out is safe but noisy, because it then covers the whole repository.

### 11. Unknown means no
If GitHub cannot be reached, a commit cannot be fetched or a token lacks access, the gate stays closed and says why. An outage can delay a release; it cannot approve one.
