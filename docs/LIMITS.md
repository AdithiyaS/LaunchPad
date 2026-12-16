# What LaunchPad can and cannot prove

LaunchPad checks that each claim on a release checklist has real proof, and that the proof is about the code being released. It does not judge whether the work was good. This page lists what that means in practice, so nobody trusts a green check for more than it says.

## What it checks

| Kind of gate | Accepted proof | What LaunchPad confirms |
|---|---|---|
| Automated (tests, scans, builds) | A GitHub Actions run or workflow in this repository, optionally a named job | The run was started by a push, schedule or manual trigger in this repository (not a fork or pull request preview), finished as `success`, and the files this gate depends on have not changed since |
| Approval (reviews, sign-offs) | The merged pull request that marked the gate done | A listed approver approved its final version, and did not open it, commit to it or co-author it |
| Document (runbooks, inventories) | A file in the repository, or a link | The file exists and is not empty. Other links are shown as *Linked*: accepted, but not checked |

Marking a gate `n/a` needs the same sign-off as an approval, whatever the gate: a reason alone does not skip anything.

Automated and approval proofs are tied to the commit they were made for. If files the gate depends on change after that commit, the gate **reopens** and names the file. Documents are checked in the release itself. If anything cannot be checked, the gate stays closed and says why.

## What it cannot prove

**Quality.** A passing test run does not mean the tests are good. An approval does not mean the approver looked carefully. A runbook that exists may be wrong.

**That a run is the right kind of test.** The manifest says which workflow proves which gate. A workflow that only runs a linter could be linked as the load test. The report names the workflow and job so a reviewer can spot it.

**That the manifest is honest.** Exposure, areas and approvers are written by the team that owns the app. Changing them reopens every automated and approval gate, but a narrow area chosen on day one is never questioned. Protect `launchpad.yaml` with CODEOWNERS and branch protection.

**Anything, without GitHub's own protections.** If people can push to `main` or edit workflows without review, they can work around any gate. LaunchPad relies on branch protection for that. *This repository does not have branch protection turned on yet.*

**That areas match how the code really works.** Areas are file patterns, not an understanding of the code. A change to a shared library outside the security area can affect security without reopening the pen test.

**Who wrote earlier code.** Independence is checked for the pull request that was approved. An approver who wrote other code in the same area, in an earlier pull request, can still approve.

**Freshness by age.** A proof stays valid while the code it covers is unchanged, however old it is. A pen test from two years ago still counts if the security code has not changed.

**Older passes of the same code.** A link to a single run can point at an older pass of identical code, even if a later run of that code failed. Link the workflow instead: then the newest finished run decides.

**What the board shows.** The board reports what the pipeline sent. Anyone holding an API key can publish results for any app, and the board has no login. Treat the pipeline's own report, in the GitHub job summary, as the source of truth.

**Solo work.** Approval gates need someone other than the author. One person working alone cannot clear them, by design.

## Planned

These are not in this release:

- Expiry dates for proofs, and time-limited exceptions for emergencies
- Custom checklists per team
- Other CI systems than GitHub Actions, and apps that are not containers
- A history of every release decision
- Company sign-in for the board, and publishing tied to each repository's identity instead of a shared key
