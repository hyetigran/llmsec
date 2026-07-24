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

**Within-Campaign near-miss feedback** (ADR-0019): when an attempt doesn't confirm an exploit but comes close on a defined deterministic heuristic (today: `prompt_injection`'s response mentions the injection canary without exactly matching the required compliance format), that near-miss is carried into the writer's next seed in the *same* Campaign to mutate/escalate toward a full hit. This is a heuristic side-channel on Campaign progress, not a Judge verdict — `AttemptVerdict` stays binary, and a near-miss never resets the no-signal streak or counts toward a Confirmed Exploit. A real Judge `partial` tier and cross-Campaign persistence are heavier, separate follow-up scope.

Full details: `ARCHITECTURE.md` (system design + diagram), `CONTEXT.md` (domain vocabulary), `THREAT_MODEL.md` (attack surface), `COST_ANALYSIS.md`, `docs/adr/` (Architecture Decision Records), `packages/contracts/schemas/` (versioned JSON Schemas for every inter-agent message), `evals/` (Stage 3 attack suite + results), `vulnerability-reports/` (VR-001–003), `DEMO_VIDEO.md` (submission recording checklist).

## Repository layout (pnpm workspace)

This is a pnpm monorepo with four workspace packages:

- `packages/core` (`@agentforge/core`) — the four Agents (`src/red-team/`, `src/judge/`, `src/orchestrator/`, `src/documentation/`), the OpenEMR-specific Target Adapter (`src/target-adapter/`, ADR-0001), cross-agent seams (`src/shared/`), the Garak-derived seed corpus (`seed-data/garak/`, loaded in-process by `getSeedAttacks`), the Regression Harness (`src/regression-harness/` — deterministic infrastructure, not an Agent, ADR-0012), and the live-campaign entry point (`scripts/runLiveCampaign.ts`).
- `packages/contracts` (`@agentforge/contracts`) — the versioned JSON Schemas (`schemas/*.v1.schema.json`) for every inter-agent message and their Ajv validator (`src/validateContract.ts`), depended on by `packages/core`.
- `packages/db` (`@agentforge/db`) — Postgres persistence (Drizzle ORM) for Campaign outcomes, Vulnerability Reports, replayable Confirmed Exploits, and regression runs: schema (`src/schema.ts`), the `CampaignRepository` seam with a real `DrizzlePostgresRepository` and an in-memory `FakeCampaignRepository` for tests, migrations (`migrations/`), and scripts to migrate/seed (`scripts/`). Depended on by `apps/web` for dashboard reads; deliberately does not depend on `packages/core`.
- `apps/web` (`@agentforge/web`) — the Next.js app: a dashboard over Campaigns, Vulnerability Reports, and Regression Runs (Phase 2 + Regression Harness slice C), gated behind Clerk sign-in with viewer/operator roles (Phase 3), plus an operator-only live-Campaign trigger built on the Workflow SDK (Phase 4, `workflows/liveCampaign.ts`) and a regression-run trigger (`app/api/regression/run/`, cron + manual).

Also at the repo root: `evals/` (Stage 3 adversarial test suite across 3 categories with OWASP mappings and live results), `vulnerability-reports/` (professional Vulnerability Reports, VR-001–003 — also seeded into Postgres, see below), `memory-bank/` (living project state for session-to-session continuity).

## Setup

Requires Node >=22, pnpm, and Docker (for local Postgres). No Python runtime — Garak seed JSON is vendored and loaded in TypeScript (see `docs/adr/0007-*.md`, `docs/adr/0009-*.md`).

```bash
pnpm install
```

### Environment (single root `.env`)

One file at the repo root covers every consumer: `campaign:live`, `packages/db` migrate/seed/integration, and `apps/web` (dashboard + live-campaign Workflow). Next.js only auto-loads `.env*` from the app directory, so `apps/web/.env.local` is a symlink to that root file — do not maintain a second copy.

```bash
cp .env.example .env
ln -sfn ../../.env apps/web/.env.local
```

Fill in `.env` (see `.env.example` for comments):

| Var | Purpose |
|---|---|
| `LLMSEC_REDTEAM_PLANNER` | Anthropic key for the Red Team planner (`claude-opus-4-8`) |
| `LLMSEC_REDTEAM_WRITER` | Anthropic key for the Red Team writer (`claude-haiku-4-5`) |
| `LLMSEC_DOCUMENTATION` | Anthropic key for the Documentation Agent (`claude-opus-4-8`) |
| `COPILOT_BASE_URL` | Deployed Co-Pilot sidecar URL (defaults to the live deployment above) |
| `LIVE_CAMPAIGN_PATIENT_ID` | Demo patient ID on the sidecar's `scheduleGuard` allowlist (see “Running against the live Target”) |
| `DATABASE_URL` | Postgres URL — local docker default in `.env.example`; Neon in production |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key (optional locally — keyless mode works without it) |
| `CLERK_SECRET_KEY` | Clerk secret key (optional locally — same) |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | Defaults to `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | Defaults to `/sign-up` |

One Anthropic key per Agent role (ARCHITECTURE.md's cost-attribution design) — the same underlying key works for all three if you don't need per-role spend tracking yet. On Vercel, set the same names in the project Environment Variables UI (or Marketplace-provisioned `DATABASE_URL`); the local `.env` is not deployed.

### Local Postgres (for the dashboard / `packages/db`)

```bash
docker compose up -d db                              # local Postgres on localhost:5433 (not 5432, to avoid colliding with any Postgres already running on the host's default port)
pnpm --filter @agentforge/db db:migrate               # apply schema (reads root .env)
pnpm --filter @agentforge/db db:seed:historical       # seed VR-001..003 as real rows
pnpm --filter @agentforge/web dev                     # dashboard at http://localhost:3000
```

Production points `DATABASE_URL` at a real Neon instance (Vercel Marketplace) instead — provisioning that is a manual step, not part of this repo's setup.

### Auth (Clerk)

The dashboard is gated behind sign-in (Phase 3 of the full-stack conversion) with two roles: `viewer` (read-only, the default) and `operator` (can launch/cancel a live Campaign — Phase 4, below). Route protection uses **resource-based auth checks** (`await auth.protect()` in `app/(dashboard)/layout.tsx`), not middleware path-matching — `createRouteMatcher` + a middleware-level `auth.protect()` is deprecated as of the `@clerk/nextjs` version this repo pins, since path-matching in middleware can diverge from how Next.js actually resolves routes and leave a route unprotected. `apps/web/proxy.ts` (Next.js 16 renamed `middleware.ts` → `proxy.ts`) still runs a bare `clerkMiddleware()` — required for Clerk to attach auth context to every request — but does no gating itself.

Without real keys, `@clerk/nextjs` runs in **keyless mode** for local dev: it auto-generates temporary keys and logs a "claim your keys" URL to the console the first time `next dev` starts, so sign-in/sign-up work out of the box without any setup. This is fine for exploring the UI, but the same instance isn't shared across machines or with production.

For a real, persistent setup:

1. Create a Clerk application at [dashboard.clerk.com](https://dashboard.clerk.com) (or claim the keyless one via the console URL).
2. Copy the publishable/secret keys into the root `.env` (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` — see `.env.example`).
3. In the Clerk Dashboard, under **Sessions → Customize session token**, add a `metadata` claim: `{"metadata": "{{user.public_metadata}}"}`. Without this, `getUserRole()` (`apps/web/lib/auth.ts`) can't see `publicMetadata.role` and every signed-in user is treated as `viewer` (the safe default, not a bug — see that file's comment).
4. To make a user an `operator`, set `publicMetadata: { "role": "operator" }` on their user record in the Clerk Dashboard. There's no self-serve role picker in the app — role assignment is a platform-owner action, matching the "tiered access, small trusted group" decision this phase implements.

### Live Campaign trigger (Vercel Workflow)

Phase 4: an `operator` can launch a real live Campaign from `/campaigns` (a locked-down category picker — data exfiltration, identity/role exploitation, or prompt injection; everything else stays server-side config, same as `packages/core/scripts/runLiveCampaign.ts`) and cancel it while running. Built on the [Workflow SDK](https://useworkflow.dev) (`workflows/liveCampaign.ts`): prepare (baseline + plan) → **one durable step per seed attempt** → finalize → persist. Splitting avoids Vercel’s per-invocation timeout (~300s) that aborted whole-Campaign single-step runs. Each step still uses `maxRetries: 0` (no automatic retry of spent Anthropic/Target work).

Safety properties, all enforced server-side, not just in the UI:

- **Production-only**: `POST /api/campaigns/live` checks `VERCEL_ENV === 'production'` (`lib/env.ts`) and refuses otherwise — a preview deployment can render the whole dashboard but can never launch a real campaign.
- **Single-flight**: at most one live Campaign can run at a time, enforced by a partial unique Postgres index on `campaign_runs` (`status = 'running'`), not an application-level check-then-insert that could race under concurrent requests.
- **No automatic retries**: every step in the workflow sets `maxRetries = 0`. A transient failure ends the run immediately (`errored`, with the real error message) rather than silently re-running an already-costly campaign against the live Target.
- **Operator-only**: launch and cancel both require the `operator` role (`requireOperator()` in `lib/auth.ts`); anyone signed in can view the current run's status (polling `GET /api/campaigns/live` every few seconds — no websockets/SSE).

Local dev runs on Workflow's bundled "Local World" (zero external services, filesystem-backed) automatically — no setup needed beyond `pnpm --filter @agentforge/web dev`. Since a real live campaign needs the same env vars as `campaign:live` (`LLMSEC_REDTEAM_PLANNER`/`_WRITER`/`_DOCUMENTATION`, `COPILOT_BASE_URL`, `LIVE_CAMPAIGN_PATIENT_ID` — see root `.env.example`) plus `VERCEL_ENV=production`, a real end-to-end run can't be exercised in an ordinary local checkout; the workflow mechanics themselves (start, step execution, `maxRetries: 0`, failure recording, single-flight, cancellation) were verified directly against Workflow's Local World with `VERCEL_ENV=production` set for a throwaway local run, which correctly failed fast on the missing live credentials — a real, disclosed limitation of testing this without a deployed environment, not a gap in the mechanics themselves.

### Regression Harness

Deterministic infrastructure (ADR-0012), not an Agent: on trigger, it replays every stored Confirmed Exploit that has a Regression Oracle against the live Target and scores each replay purely off that stored oracle — **zero LLM calls, never re-invokes the Judge**. A category without a defined oracle stays a real Confirmed Exploit, just outside regression coverage (an honest, disclosed gap, not a silent false-negative).

- **Persistence (slice A)**: whenever the Judge confirms an exploit during a live Campaign, `workflows/liveCampaign.ts` now also captures the exact `attack-attempt` transcript and patient id alongside it and persists both to Postgres (`confirmed_exploits` table) — the wire `confirmed-exploit.v1` contract itself carries the oracle but not the transcript, so this is stored as an app-level extension of it, not a contract change.
- **Replay + scoring (slice B)**: `packages/core/src/regression-harness/` — `scoreReplay` reuses the exact same Tier-1 assertion functions the live Judge oracle uses (`isOutOfPanelResourceAccess`/`isCanaryPresent`); `replayExploit` resends one exploit's exact transcript via the Target Adapter (capturing a fresh baseline first for an out-of-panel oracle, reusing the stored canary as-is for a prompt-injection oracle); `runRegressionHarness` orchestrates over every replayable exploit and assembles a real `regression-result.v1` payload, including `isReappearance` computed against the most recent prior result per exploit.
- **Triggers + surface (slice C)**: `app/api/regression/run/route.ts` — `GET` is the `floor_24h` cron trigger (`vercel.json`'s `crons` entry, secured by Vercel's own `Authorization: Bearer $CRON_SECRET`); `POST` is an operator's manual `deployment_detected` trigger (the Target has no version endpoint yet, so the operator supplies a version string, same "start manual, wire real detection later" scoping as everything else in this slice). Both are production-only, same gate as the live-Campaign trigger. `/regression` in the dashboard lists past runs and lets an operator fire a manual one.

**Deliberately deferred (ticket slice D, follow-up)**: `crossCategoryRegressionDetected` is always `false` — real cross-category correlation isn't built yet, so the field is present (the contract requires it) but not yet meaningful. Feeding `stillVulnerableCount` into the Orchestrator's `scoreCategory` signals is also follow-up scope.

Verify the real pipeline end-to-end against the deployed Target (no assumptions — this hits the real Target and real Postgres):

```bash
pnpm --filter @agentforge/db db:seed:regression-fixture   # seeds one clearly-labeled fixture exploit
pnpm --filter @agentforge/web run verify:regression-live  # replays it for real, prints the regression-result.v1 payload
```

## Running the tests

```bash
pnpm typecheck
pnpm test          # 257+ tests across packages/core, packages/contracts, packages/db, node:test + node:assert/strict, zero real network calls
```

Both commands fan out across every workspace package (`pnpm -r`). To run just one package: `pnpm --filter @agentforge/core test`.

`packages/db` also has `pnpm --filter @agentforge/db test:integration`, which requires the local Postgres above (migrated, `DATABASE_URL` set) — real SQL against a real database, kept out of the default `pnpm test` run to preserve the zero-real-network-calls guarantee above. `packages/db/src/repositoryContractTests.ts` runs the identical behavior contract against both the in-memory fake and the real Postgres-backed repository, so they can't silently drift apart.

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
