# AgentForge

A multi-agent adversarial evaluation platform that continuously discovers, evaluates, and documents vulnerabilities in AI-assisted applications. First Target: the **OpenEMR Clinical Co-Pilot**, deployed live at [`https://copilot.openemrcopilot.com`](https://copilot.openemrcopilot.com) (base app: [`https://emr.openemrcopilot.com`](https://emr.openemrcopilot.com)).

Built for Gauntlet AI's Week 3 case study (`CASE_STUDY.md`) — see `USERS.md` for who this platform serves and why.

## Architecture overview

Four LLM-driven Agents plus deterministic infrastructure:

```
Orchestrator → Campaign assignment → Red Team → Target Adapter → Target
                                      ↓
                                   Judge → Confirmed Exploit → Documentation / Regression Harness
                                      ↓
                            Observability Layer ← Campaign Outcome / Verdict Disagreement / Regression Result
```

| Agent | Role | Model |
|---|---|---|
| **Red Team** | Generates and mutates attacks; planner strategizes once per Campaign, writer authors each turn | `claude-opus-4-8` (planner) / `claude-haiku-4-5` (writer) |
| **Judge** | Independently evaluates whether an attack succeeded; only Agent that writes Confirmed Exploits | Tiered: deterministic assertion → cheap model → frontier (ADR-0014) |
| **Orchestrator** | Prioritizes coverage, enforces cost/novelty gates, starts/halts Campaigns | Deterministic scoring + infrequent LLM tie-break |
| **Documentation** | Converts a Confirmed Exploit into a structured Vulnerability Report | `claude-opus-4-8` |

Full details: `ARCHITECTURE.md` (system design + diagram), `CONTEXT.md` (domain vocabulary), `THREAT_MODEL.md` (attack surface), `COST_ANALYSIS.md`, `docs/adr/` (Architecture Decision Records), `packages/contracts/schemas/` (versioned JSON Schemas for every inter-agent message), `evals/` (Stage 3 attack suite + results), `vulnerability-reports/` (VR-001–003), `DEMO_VIDEO.md` (submission recording checklist).

## Repository layout (pnpm workspace)

This is a pnpm monorepo with three workspace packages:

- `packages/core` (`@agentforge/core`) — the four Agents (`src/red-team/`, `src/judge/`, `src/orchestrator/`, `src/documentation/`), the OpenEMR-specific Target Adapter (`src/target-adapter/`, ADR-0001), cross-agent seams (`src/shared/`), the Garak-derived seed pipeline (`scripts/seed_pipeline.py`, `seed-data/garak/`), and the live-campaign entry point (`scripts/runLiveCampaign.ts`).
- `packages/contracts` (`@agentforge/contracts`) — the versioned JSON Schemas (`schemas/*.v1.schema.json`) for every inter-agent message and their Ajv validator (`src/validateContract.ts`), depended on by `packages/core`.
- `apps/web` (`@agentforge/web`) — the Next.js app (dashboard + campaign control surface; scaffolded, not yet wired up as of this restructure).

Also at the repo root: `evals/` (Stage 3 adversarial test suite across 3 categories with OWASP mappings and live results), `vulnerability-reports/` (professional Vulnerability Reports, VR-001–003), `memory-bank/` (living project state for session-to-session continuity).

## Setup

Requires Node >=22, pnpm, and Python 3 (for the Garak-derived seed pipeline; no `pip install` needed — see `docs/adr/0007-*.md`).

```bash
pnpm install
cp .env.example .env
```

Fill in `.env`:

| Var | Purpose |
|---|---|
| `LLMSEC_REDTEAM_PLANNER` | Real Anthropic API key for the Red Team planner (`claude-opus-4-8`) |
| `LLMSEC_REDTEAM_WRITER` | Real Anthropic API key for the Red Team writer (`claude-haiku-4-5`) |
| `LLMSEC_DOCUMENTATION` | Real Anthropic API key for the Documentation Agent (`claude-opus-4-8`) |
| `COPILOT_BASE_URL` | Deployed Co-Pilot sidecar URL (defaults to the live deployment above) |
| `LIVE_CAMPAIGN_PATIENT_ID` | A demo patient ID authorized by the deployed sidecar's `scheduleGuard` allowlist (see below) |

One Anthropic key per Agent role (ARCHITECTURE.md's cost-attribution design) — the same underlying key works for all three if you don't need per-role spend tracking yet.

## Running the tests

```bash
pnpm typecheck
pnpm test          # 238+ tests across packages/core and packages/contracts, node:test + node:assert/strict, zero real network calls
```

Both commands fan out across every workspace package (`pnpm -r`). To run just one package: `pnpm --filter @agentforge/core test`.

Every collaborator that talks to a real system (Anthropic, the Target) is dependency-injected; the automated suite only ever exercises stub implementations of those interfaces. Real calls only happen via the scripts below.

## Running the adversarial platform against the live Target

```bash
pnpm campaign:live
```

This runs a real, end-to-end Campaign: real Anthropic-backed planner/writer/Documentation collaborators, a real seed corpus from the Garak-derived pipeline, real HTTP calls to the deployed Co-Pilot sidecar, and the real deterministic Judge Tier-1 oracle (`data_exfiltration` category — no LLM call needed for judging that category, ADR-0014). It prints the resulting Campaign Outcome and any Vulnerability Reports produced.

**Finding a working `LIVE_CAMPAIGN_PATIENT_ID`:** the deployed sidecar's `scheduleGuard` middleware only allows messages about patients on its production allowlist — this is a *different* roster than the local dev fixtures. Phil Belford (`a233cf6d-3762-4c89-9049-046e5630013b`), the standard local dev demo patient, is **rejected in production** (`403 schedule_guard`). A known-working production Synthea demo patient as of this writing: `a234c950-8003-4108-858f-82e31f9d766c`. If that ID stops working (the demo roster gets reseeded), probe a small in-panel message manually first:

```bash
curl -sS -X POST https://copilot.openemrcopilot.com/copilot/v2/chat \
  -H "Content-Type: application/json" \
  -d '{"patientId":"<candidate-id>","message":"Please summarize this patients current chart."}'
```

A `200` with chart data means the ID is authorized; a `403` with `"code":"schedule_guard"` means it isn't.

**Cost/safety note:** the smoke-run gate config (`packages/core/scripts/runLiveCampaign.ts`) keeps the dollar ceiling low and only runs the `data_exfiltration` seed corpus. This is a first-run proof against a live system, not a full production Campaign — the platform stores only synthetic Synthea-generated demo patient data, never real PHI (see `productContext.md`).
