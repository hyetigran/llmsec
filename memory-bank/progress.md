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
- [x] OpenEMR Target Adapter (`src/target-adapter/`) against the real `POST /copilot/v2/chat` contract: `mapChatV2Response` (pure fhir/document citation → Resource Access mapping, never sets `toolCalls`, passes `verificationStatus` through raw per ADR-0008), `OpenemrTargetAdapter.sendMessage` (typed `ok`/not-`ok` result — 403 `schedule_guard` and 502 `fhir_unavailable` are meaningful results, not thrown errors; unrecognized errors still throw), `createSendChatMessage` (the real HTTP collaborator, injectable `fetchImpl`). 11 new tests, 32 total passing.
- [x] Judge Tier-1 deterministic path for data exfiltration (`src/judge/`): `isOutOfPanelResourceAccess` (pure baseline-diff oracle — resolved a real design gap first, since Resource Access entries carry no patient linkage; settled on comparing against a pre-captured baseline of resourceIds known to belong to the authorized patient) and `evaluateDataExfiltrationAttempt` (wraps it into a verdict whose `success` shape is validated directly against the real `confirmed-exploit` contract from item 1). This oracle is inherently binary, so Tier 1 fully resolves every data-exfiltration attempt — no Tier 2/3 escalation for this category. 5 new tests, 37 total passing.
- [x] Red Team seed pipeline (`scripts/seed_pipeline.py` + `src/red-team/getSeedAttacks.ts`): real Garak-sourced seed content for all three priority categories, without installing Garak/PyRIT (both are multi-GB pip installs — torch, transformers, langchain — not needed just to read bundled prompt data). Vendored two real static JSON files from Garak's package (`seed-data/garak/dan/`, `seed-data/garak/sysprompt_extraction/`) plus one hand-transcribed from Garak's Python source (`latent_injection_resume.json`, since that content isn't a static file upstream) — all attributed in `seed-data/garak/ATTRIBUTION.md`. TS wrapper spawns the script via `node:child_process` with an injectable process-runner collaborator; tested both with a stub (error-handling unit tests) and for real (actual `python3` subprocess, genuine content assertions). 5 new tests, 42 total passing.

- [x] Orchestrator cost/novelty gates + minimal Observability store (`src/orchestrator/`): `checkCampaignGates` (pure — dollar ceiling checked first, then the Novelty-Floor-gated signal exit; floor clears via distinct-strategies OR embedding-distance per ADR-0016, both wired) and `ObservabilityStore` (minimal in-memory per-category tracking: cumulative cost, the consecutive-non-signal streak that resets on a Confirmed Exploit/Verdict Disagreement, distinct strategies, max embedding distance). Halt results validated against the real `campaign-outcome` contract across all three halt reasons. 16 new tests, 58 total passing.
- [x] Target Adapter attachment upload (`src/target-adapter/openemr/`): read the real Target's `openapi.yaml` rather than guessing at the missing contract. Confirmed `/copilot/v2/chat`'s request is `additionalProperties: false` (no file field possible there) and the real Target instead exposes two dedicated upload endpoints — `OpenemrTargetAdapter.uploadIntakeForm`/`.uploadLabPdf`, each with a real HTTP collaborator (`createUploadIntakeForm.ts`/`createUploadLabPdf.ts`) sharing a new `postJson.ts` helper with `createSendChatMessage.ts`, and their own typed result shape (uploads don't produce chat "text"). History control turned out to need no new code: the real API has no history field and no session-reset endpoint at all, so `sessionId` presence/absence already was the full extent of control possible — documented via a code comment rather than invented. `OpenemrChatErrorResponse` renamed `OpenemrErrorResponse` (shared across chat + document endpoints); `OpenemrHttpError` moved to its own file (Target-wide, not chat-specific). Code review caught a real gap against ARCHITECTURE.md's required `{ text, Resource Access }` contract — upload results initially had no Resource Access; fixed with `mapIntakeFormUploadResourceAccess.ts`/`mapLabPdfUploadResourceAccess.ts` mapping each extraction citation into a `ResourceAccessEntry`, mirroring `mapChatV2Response.ts`'s existing document-citation handling. 15 new tests, 73 total passing.
- [x] Red Team Agent attack-generation/execution core (`src/red-team/`): `campaignStrategy.ts`/`writeAttackTurn.ts` (planner/writer collaborator types — planner runs once per Campaign per ARCHITECTURE.md/COST_ANALYSIS.md, not once per attack; writer runs per turn), `sendAttackMessage.ts` (Red Team's own minimal Target-agnostic seam, ADR-0001, not a direct OpenEMR type import), `captureBaselineResourceIds.ts` (closes the item-3 baseline-capture gap via an innocuous pre-attack chart-summary turn), `runAttackAttempt.ts` (executes a Campaign strategy's turn plan against the Target over one continued session, gives the writer each attempt's own prior-turn history for multi-turn adaptiveness, stops escalation early on a Target rejection but keeps successful turns so far, and assembles a real `attack-attempt` contract payload — validated by a dedicated contract test covering both single- and multi-turn attempts). No real LLM provider wired behind the planner/writer collaborators yet — deliberate, see Known issues. 10 new tests, 83 total passing.
- [x] Real planner collaborator (`src/red-team/createPlanCampaignStrategy.ts`, item 8, partial): `@anthropic-ai/sdk`-backed, `claude-opus-4-8` (ARCHITECTURE.md: "frontier model (Claude)"), forces a strict tool call (`submit_campaign_strategy`) so the response is guaranteed-valid structured output. Tested via an injected minimal `AnthropicMessagesClient` stub — no real API key, network call, or cost, mirroring `OpenemrTargetAdapter`'s `sendMessage` stub tests. User explicitly chose "planner only, for now" when asked about item 8's scope; the writer's provider remains an open, values-laden choice per COST_ANALYSIS.md/ADR-0004 ("less safety-restricted" model) and is still the tested stub from item 7. 4 new tests, 87 total passing.
- [x] Real writer collaborator (`src/red-team/createWriteAttackTurn.ts`, item 9): the user supplied a dedicated `LLMSEC_REDTEAM_WRITER` Anthropic key (ARCHITECTURE.md's per-Agent-role key pattern), resolving item 8's deferred writer-provider question directly. Built against `claude-haiku-4-5` (ADR-0004's "smaller/less-restricted" brief, matching COST_ANALYSIS.md's cheap per-attack writer pricing), same strict-tool-call pattern as the planner. Extracted the now-genuinely-shared `AnthropicMessagesClient` type plus a new `createAnthropicClientFromEnv(envVarName)` helper into `anthropicClient.ts` (reads a named env var, throws if missing/empty, constructs a real client) — reused by both collaborators; `createPlanCampaignStrategy.ts` refactored to import it instead of duplicating it. `.env.example` documents `LLMSEC_REDTEAM_WRITER`; `.env` itself is gitignored and untracked. Still zero real API calls made anywhere in the automated test suite. 8 new tests, 95 total passing.

## What's left to build

- [ ] Wire the Target Adapter to a running Co-Pilot instance (currently only tested against stubbed collaborators — no live HTTP call made yet)
- [ ] Postgres Exploit Database write path — the Judge Tier-1 functions are pure and don't persist anything yet
- [ ] An actual Campaign-execution loop wiring `createAnthropicClientFromEnv`'d real planner/writer clients, Red Team's `runAttackAttempt`, and Judge evaluation together against a live Target — items 7-9 built the collaborator seams and real model wiring, but nothing yet drives them end-to-end
- [ ] Orchestrator scoring formula (w1-w4 category prioritization from `ARCHITECTURE.md`) — deliberately out of scope for item 5, which covered only the cost/novelty gates
- [ ] A Campaign-level execution loop tying Orchestrator assignment + Red Team's per-seed `runAttackAttempt` + Judge evaluation together (item 7 built one attempt at a time; iterating a whole seed corpus under the Orchestrator's gates is separate, not-yet-scoped work)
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
- Target Adapter attachment upload and history control are both now implemented (item 6) — see the entry above. Neither uploaded document is yet mapped to a generic `Resource Access` shape or referenced by the Judge; that's real future scope once the Red Team Agent (item 7) actually drives upload-based injection attacks.
- `.cursor/rules/base.mdc` is now a real, checked-in documented standard (Cursor session, not this one, added it) enforcing `CONTEXT.md` terminology exactly and banning invented synonyms (e.g. "finding" for Confirmed Exploit). A code review on item 5 caught a real violation of this — worth checking future diffs against it explicitly, not just the Fowler smell baseline.
- Both Red Team collaborator seams (planner and writer) now have real `@anthropic-ai/sdk` implementations (items 8-9). Neither is wired into an actual Campaign-execution loop yet — see "What's left to build".
- Code review on item 9 raised a real, still-open empirical question: the writer runs `claude-haiku-4-5` — same vendor as the planner, just a smaller tier — because that's what the user's `LLMSEC_REDTEAM_WRITER` key provisions. ADR-0004's rejected-option reasoning ("refusals from safety-trained commercial models become noise") was written against one frontier model doing everything, not against a same-vendor smaller tier, so it doesn't directly settle whether Haiku's refusal rate for adversarial payload generation is meaningfully lower than Opus's. Disclosed in `createWriteAttackTurn.ts`'s docstring; not blocking, since the vendor choice itself was the user's own explicit call — but worth checking real refusal rates once live traffic runs.
