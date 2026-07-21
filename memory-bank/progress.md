# Progress — AgentForge

## What works / exists

- [x] Domain vocabulary (`CONTEXT.md`)
- [x] Architecture document (`ARCHITECTURE.md`)
- [x] Threat model for OpenEMR Co-Pilot (`THREAT_MODEL.md`) including `scheduleGuard` tool-layer gap
- [x] Cost analysis with tiered-Judge finding (`COST_ANALYSIS.md`)
- [x] Case study narrative (`CASE_STUDY.md`)
- [x] ADRs 0001–0016 under `docs/adr/`
- [x] JSON Schema contracts under `contracts/`:
  - `campaign-assignment.v1`
  - `attack-attempt.v1`
  - `confirmed-exploit.v1`
  - `vulnerability-report.v1`
  - `campaign-outcome.v1`
  - `regression-trigger.v1`
  - `regression-result.v1`
  - `error.v1`
- [x] Git remote linked; histories merged
- [x] Memory Bank (`memory-bank/`)
- [x] TypeScript/Node project scaffold (`package.json`, `tsconfig.json`, `tsconfig.build.json`)
- [x] Contract validation helper (`src/contracts/validateContract.ts`, Ajv 2020-12) + tests for all 8 contracts, one file per contract, 21 passing — including full branch coverage of the `judgeModelFamily` tier conditional and the `haltReason`/`noveltyFloor.cleared` consistency rule. Fixed a real Ajv strict-mode bug this surfaced in `campaign-outcome.v1.schema.json` (missing `"type": "object"` on two nested `if`/`then` branches).

## What's left to build

- [ ] Target Adapter (OpenEMR Co-Pilot)
- [ ] Four Agents (Red Team, Judge, Orchestrator, Documentation)
- [ ] Regression Harness + Postgres Exploit Database
- [ ] Observability Layer (logs/metrics/coverage/cost)
- [ ] Judge Golden Set + Drift monitor
- [ ] Severity Floor + Critical approval UI/path
- [ ] Eval fixtures under `./evals/` with OWASP mapping fields
- [ ] Product README
- [ ] First live Campaign against synthetic Target env

## Current status

**Architecture phase.** Specs and contracts are the deliverable; runtime platform not started. No actual LLM spend logged yet (`COST_ANALYSIS.md` projections only).

## Known issues / gaps

- `README.md` is still the GitLab starter template.
- `.DS_Store` untracked and gitignored during scaffolding.
- `validateContract(name, payload)` is 2-arg, not the 3-arg `(name, version, payload)` sketched earlier — version is pinned via the `.v1.` file lookup and each schema's `contractVersion` const instead. Revisit if a second schema version is ever introduced per contract.
- SSRF/supply-chain category mapped but not statically assessed on Target deps yet.
- Regression Oracles not yet defined for all categories (honest gap, documented).
- Highest-leverage Target finding (`scheduleGuard` not re-checked at tool layer) is code-confirmed, not yet adversarially proven.
