# How LaunchPad relates to existing tools

Production readiness is an established category, and LaunchPad borrows ideas from several of these tools. It is small on purpose and can sit alongside them.

| Tool | What it does well | How LaunchPad differs |
|---|---|---|
| Cortex, OpsLevel, Port | Developer portals with readiness scorecards and maturity programs | LaunchPad is the gate at deploy time; its results could feed a portal |
| Spotify Portal / Soundcheck (Backstage) | Tech-health checks inside Backstage | Lives in Git; no portal needed |
| Datadog Scorecards | Pass/fail rules on catalog entities, evaluated periodically | Decides one release, not a running score |
| Kosli | Records tamper-proof evidence for each build, tied to the artifact's fingerprint | Same idea of evidence tied to what ships, applied to a checklist; open source and much smaller |
| Attested Delivery (open specification) | Signed attestations with freshness windows | LaunchPad uses unsigned GitHub data and file changes instead of time windows |
| [readiness-as-code](https://github.com/jtwalters25/readiness-as-code) | Open-source readiness checks in the repository, with expiring exceptions and attestations | Closest in spirit; LaunchPad focuses on checking proof with GitHub and reopening it on file changes |
| GitHub deployment protection rules | Native hook to approve or reject a deployment | Planned: LaunchPad as a protection rule |

## The gap LaunchPad is built around

A sign-off is about a specific version of the code. LaunchPad records which commit each proof covers, and reopens only the items whose files changed since, naming the file. A change to the login code reopens the pen test but not the load test, and reverting it closes the pen test again. I did not find another tool that does this for individual checklist items, but this is a young space: corrections are welcome.
