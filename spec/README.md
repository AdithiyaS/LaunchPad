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
4. **Satisfaction**: a required, applicable gate is satisfied only when its status is `complete` with evidence, or `n/a` with a reason. A gate missing from the manifest counts as `not-started`.
5. **Result**: `ready = errors.length == 0 && blocking.length == 0`. `blocking` lists unsatisfied required gate ids in catalog order.

A pipeline must refuse to deploy when `ready` is false.

## Why a shared catalog and shared vectors

The gate decision is made in two places: the pipeline (blocking) and the Readiness API (reporting). The two implementations must never disagree, so both test suites run the same cases from `test-vectors/evaluation.json`.
