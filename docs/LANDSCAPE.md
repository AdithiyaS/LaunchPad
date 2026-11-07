# How LaunchPad relates to existing tools

Production readiness is an established category. LaunchPad is intentionally small and complements these tools.

| Tool | Focus | LaunchPad's angle |
|---|---|---|
| Cortex, OpsLevel, Port | Developer portals with readiness scorecards and maturity programs | LaunchPad is the deploy-time gate; results can feed a portal |
| Spotify Portal / Soundcheck (Backstage) | Tech-health checks inside Backstage | Git-native, no portal required |
| Datadog Scorecards | Pass/fail rules on catalog entities, evaluated periodically | Planned: push gate results as custom scorecard rules |
| Kosli | Tamper-proof change evidence and policy for regulated delivery | Same evidence-plus-policy idea, lightweight and open source |
| GitHub deployment protection rules | Native hook to approve or reject a deployment | Planned: LaunchPad as a protection-rule GitHub App |

**Positioning:** LaunchPad turns an existing checklist into code and a gate. Use it alone in small teams, or alongside a portal in larger ones.
