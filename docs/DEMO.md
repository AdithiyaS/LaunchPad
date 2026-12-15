# One-minute demo

`scripts/demo.sh` tells the whole story in four steps, using this repository's own release checklist and real GitHub data. It runs in a throwaway worktree, so it changes nothing in your checkout.

```bash
export GITHUB_TOKEN=$(gh auth token)   # only needed while the repository is private
scripts/demo.sh
```

```text
1. A claim with no proof is refused
   - `LP006` Evidence for gate "functional" must be an https link or a file path in the repository.

2. A real claim is checked with GitHub
   ✅  readiness-api · build / Build and scan passed at 2b775ea.

3. Someone changes the code after it was proven
   ⛔  apps/readiness-api/src/main/java/dev/launchpad/readiness/ReadinessApiApplication.java changed since this was proven at 2b775ea.

4. Undo the change, and the proof holds again
   ✅  readiness-api · build / Build and scan passed at 2b775ea.
```

## Recording it

| Time | Show | Say |
|---|---|---|
| 0–10 s | A checklist with every item green | "A release checklist can be green and still be wrong." |
| 10–20 s | Step 1 | "Writing *done* is not proof. LaunchPad refuses it." |
| 20–35 s | Step 2 | "For a real claim, it asks GitHub: did this run pass, for this code?" |
| 35–50 s | Step 3, then the board with the gate marked **Reopened** | "Change the code after sign-off, and that one gate reopens, naming the file." |
| 50–60 s | Step 4 | "Only the gates that depend on the change reopen. Revert it, and the proof holds again." |

Start the board with `docker compose up -d` and `make publish-local` (see the README).
