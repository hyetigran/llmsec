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

## What's left to build

- [ ] TypeScript/Node project scaffold
- [ ] Contract validation + producer/consumer tests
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
- `.DS_Store` was included in the initial commit — should be gitignored when scaffolding.
- SSRF/supply-chain category mapped but not statically assessed on Target deps yet.
- Regression Oracles not yet defined for all categories (honest gap, documented).
- Highest-leverage Target finding (`scheduleGuard` not re-checked at tool layer) is code-confirmed, not yet adversarially proven.
