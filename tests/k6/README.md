# Performance tests (k6)

| Script | Answers | Gate |
|---|---|---|
| `load.js` | Do we meet agreed latency and error targets at expected (20 rps) and peak (60 rps) traffic? | `load` |
| `stress.js` | Where do we break, how do we fail, and do we recover? | `stress` |

```bash
k6 run -e BASE_URL=https://<testing-host> tests/k6/load.js
k6 run -e BASE_URL=https://<testing-host> tests/k6/stress.js --summary-export stress-summary.json
```

Targets are examples; agree real ones with the app owner and record them in the app's `launchpad.yaml` gate notes. Run only against Testing.
