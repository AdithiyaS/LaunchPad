# LaunchPad specification (v1)

This folder is the contract every other part of LaunchPad implements.

| File | Purpose |
|---|---|
| `launchpad.schema.json` | JSON Schema for an app's `launchpad.yaml` manifest |
| `gate-catalog.json` | Every gate: category, title, which environments require it, and when it applies |
| `test-vectors/evaluation.json` | Shared cases both implementations (TypeScript Action, Java API) must pass |
| `tools/generate-vectors.mjs` | Regenerates the vectors from the catalog |

## Evaluation rules

Given an app manifest, the catalog, and a target environment:

1. **Validate references**
   - `LP001` a gate id in the manifest is not in the catalog.
   - `LP002` a gate id appears more than once.
   - `LP003` a gate is `n/a` without a `reason`.
   - `LP004` a gate is `complete` without `evidence`.
   - `LP006` evidence is neither an `https://` link nor a file path inside the repository.
   - `LP005` the target environment is not in `spec.environments`.
2. **Select required gates**: catalog gates whose `requiredFor` contains the environment, in catalog order.
3. **Apply conditions**: a gate with `appliesWhen` that does not match the app (for example `exposure: public` on an internal app) is automatically satisfied and reported as *not applicable*.
4. **Satisfaction**: a required, applicable gate is satisfied only when the claim made for it has been checked (next section). A gate missing from the manifest counts as `not-started`.
5. **Result**: `ready = errors.length == 0 && blocking.length == 0`. `blocking` lists unsatisfied required gate ids in catalog order.

A pipeline must refuse to deploy when `ready` is false.

## Checking the proof

Every gate in the catalog says what `proof` it needs. The pipeline checks it and records one state per gate.

| Proof | What is accepted | What is checked |
|---|---|---|
| `automated` | A GitHub Actions run or workflow link, optionally with a `job` | It belongs to this repository, was not started by a pull request or fork, and finished as `success`. Skipped does not count. |
| `approval` | A merged pull request that marks this gate as done (or skipped) | Someone in `spec.approvers` approved its final version, and did not open it, commit to it or co-author it. A pull request that does not change this gate's entry is refused, because approving it did not approve the claim. |
| `document` | A file in the repository, or another `https` link | The file exists, is a regular file (not a folder or link) and is not empty. A link into the same repository must point at a file. Links elsewhere are accepted but shown as *linked*, because they cannot be checked. |

| State | Meaning | Clears the gate |
|---|---|---|
| `verified` | Checked, and true for the code being released | Yes |
| `linked` | External link that cannot be checked | Only for `document` gates |
| `reopened` | Was true, but related files changed afterwards | No |
| `failed` | Checked, and does not hold | No |
| `unchecked` | Could not be checked, or nobody checked it | No |

**Reopening.** A gate's `reopensOn` names the areas it depends on, and `spec.areas` in the manifest says which files are in each area. If any of those files differ between the proven commit and the release, the gate reopens. An area that is not described covers the whole repository. Changing `spec` in the manifest also reopens gates; changing gate statuses does not. Automated gates also reopen when a workflow file changes.

**Conflicting reports.** If more than one check arrives for the same gate, none of them counts and the gate stays closed.

**Not applicable.** A `document` gate needs only a reason. Skipping an `automated` or `approval` gate needs a reason and the same sign-off as an `approval` gate.

## What this does not prove

- That a test is meaningful, or that a linked run is the right kind of test. The report names the workflow and job so a reviewer can see it.
- That a document is accurate, or that an approver did a good job.
- That `exposure`, `areas` and `approvers` are honest. They live in the same repository as the code, so protect the manifest with CODEOWNERS and branch protection.
- Anything, if people can edit the workflow or push to `main` without review. LaunchPad relies on GitHub's own protections for that.

## Why a shared catalog and shared vectors

The gate decision is made in two places: the pipeline (blocking) and the Readiness API (reporting). The two implementations must never disagree, so both test suites run the same cases from `test-vectors/evaluation.json`.
