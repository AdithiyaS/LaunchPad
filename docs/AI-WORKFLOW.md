# How AI was used to build LaunchPad

LaunchPad was built with an AI assistant (Claude) as a pair. This page records what the AI did, what I decided, and what I had to correct — so reviewers can judge the engineering, not just the output.

## Where AI accelerated the work
- **Research:** mapped how existing tools (Cortex, OpsLevel, Port, Datadog Scorecards, Kosli) approach readiness.
- **Planning:** turned a release checklist into a buildable plan and a gate catalog.
- **Scaffolding:** first drafts of the Action, API, Board, Helm chart, workflows, Terraform and docs.
- **Test design:** proposed the shared test-vector approach and edge cases.

## Decisions I made
- Build the kit stack-agnostic; prove it with multiple languages.
- Deploy-time gating over scoring; same-digest promotion; OIDC everywhere.
- Java for the API (my current stack), TypeScript for the Action and Board.
- Scope cuts to fit the timeline (see TIMELINE.md).

## Problems caught in review
<!-- Keep this list honest and specific; it is the most useful part of this page. -->
- A board refresh bug: a failed load for a newly selected app was hidden behind the previous app's data. Caught by a test; fixed by resetting state when inputs change.
- nginx `add_header` inside a `location` silently drops the server-level security headers; switched caching to `expires`.
- Smoke test assumed `curl` inside the app image; replaced with port-forward so it works for any image.
- Spring Boot 3.5 was past open-source support; moved to the current 4.x line and adapted to Jackson 3.
- _Add your own findings as you deploy and debug._

## Guardrails
- No secrets, credentials or sensitive data in prompts.
- AI-written code passes the same gates as mine: tests, CodeQL, Trivy, review.
- I can explain every file; anything I could not explain was rewritten or removed.
