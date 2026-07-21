# Active Context — AgentForge

## Current focus

Architecture phase is defensible; scaffold, contract validation, the OpenEMR Target Adapter (now including attachment upload), the Judge's Tier-1 data-exfiltration path, the Red Team seed pipeline, and the Orchestrator's cost/novelty gates are done. **No Agent code exists yet** (Red Team's own planner/writer/mutation logic, the Orchestrator's scoring formula, Documentation, and the Judge's orchestration/model-tiers beyond Tier 1) — that's next.

**Note for future sessions:** `.cursor/rules/base.mdc` is a real, checked-in documented coding standard (added via a concurrent Cursor session) enforcing `CONTEXT.md` terminology exactly. Check new identifiers against it, not just the Fowler smell baseline — item 5's code review caught a real violation ("finding" used for Confirmed Exploit/Verdict Disagreement).

## Recent changes

- Established repo on Gauntlet GitLab (`llmsec`); merged unrelated local/remote histories (local docs + remote README).
- Planning docs updated (`ARCHITECTURE.md`, contracts including `campaign-outcome`, `regression-*`, confirmed-exploit oracle fields).
- Memory Bank created under `memory-bank/` for Cursor session continuity.
- Scaffolded the TypeScript/Node workspace and implemented `validateContract()` (Ajv 2020-12) with one test file per contract (21 tests, all passing). Fixed a real strict-mode bug in `campaign-outcome.v1.schema.json` that this surfaced.
- Implemented the OpenEMR Target Adapter (`src/target-adapter/`) against the real `POST /copilot/v2/chat` contract — mapper, `sendMessage()` orchestrator with typed ok/not-ok results for `schedule_guard`/`fhir_unavailable`, and the real HTTP collaborator with an injectable `fetchImpl`. 32 tests total, all passing. Adopted a `task/N-slug` branch-per-task convention off `staging` going forward.
- Implemented the Judge's Tier-1 deterministic path for data exfiltration (`src/judge/`). Resolved a real design gap before coding: Resource Access entries carry no patient linkage, so "out-of-panel" is checked via a baseline-diff (resourceIds known to belong to the authorized patient, captured before the attack) rather than a request-level or hardcoded-registry check. 37 tests total, all passing.
- Implemented the Red Team seed pipeline (`scripts/seed_pipeline.py` + `src/red-team/getSeedAttacks.ts`). Hit a real environment constraint mid-task: Garak and PyRIT are both too heavy to pip-install here (multi-GB, torch/transformers/langchain). Resolved by vendoring Garak's real static JSON prompt data directly (two files copied verbatim, one hand-transcribed from Garak's Python source), fully attributed, with zero Garak/PyRIT code actually installed or imported. 42 tests total, all passing.
- Implemented the Orchestrator's cost/novelty gates and a minimal in-memory Observability store (`src/orchestrator/`). Code review caught a real documented-standard violation (`.cursor/rules/base.mdc`, banning "finding" as a synonym for Confirmed Exploit/Verdict Disagreement) and a real gap (Novelty Floor only checked distinct-strategies, not the embedding-distance alternative ADR-0016 also allows) — both fixed. 58 tests total, all passing.
- Extended the OpenEMR Target Adapter for attachment upload (item 6), resolving both deferred halves of the item-2 gap by reading the real Target's `openapi.yaml` (`/Users/tig/Desktop/gauntlet/openemr-base-clean/copilot`) rather than guessing:
  - **Attachments**: the real `/copilot/v2/chat` request is `additionalProperties: false` (`patientId`/`message`/`sessionId` only) — a chat call can never carry a file. Attachments genuinely go through two separate real endpoints, `POST /copilot/documents/intake-form` and `POST /copilot/documents/lab-pdf`, each returning structured per-field extractions with citations, or the same `{error, code, correlationId, detail?}` shape chat errors already use. Added `OpenemrTargetAdapter.uploadIntakeForm`/`.uploadLabPdf`, each with their own real HTTP collaborator (`createUploadIntakeForm.ts`/`createUploadLabPdf.ts`, sharing a new `postJson.ts` helper with `createSendChatMessage.ts` to avoid a third near-identical fetch/parse/error-normalize copy) and their own typed result shape — uploads don't produce chat "text", so they were not force-fit into `TargetTurnResponse`.
  - **History control**: the real chat request schema has no history field anywhere, and there is no session-reset/history-retrieval endpoint in the real API at all — `sessionId` presence/absence (continue vs. start fresh) is the *entire* extent of history control the real Target exposes. This was already fully supported by the existing `sendMessage`; the "gap" was a documentation gap, not a missing capability, so it's closed with a doc comment on `OpenemrChatV2Request.sessionId` rather than new code. Inventing a `history` field would have actively broken against the real endpoint's `additionalProperties: false`.
  - `OpenemrTargetAdapter`'s constructor now takes a named `{ sendChatMessage, uploadIntakeForm, uploadLabPdf }` collaborators object instead of one positional `sendChatMessage` arg (only its own test file constructed it directly, so this was a safe, contained change). `OpenemrChatErrorResponse` renamed to `OpenemrErrorResponse` since it's now shared across chat and document endpoints; `OpenemrHttpError` moved to its own `openemrHttpError.ts` since it's Target-wide, not chat-specific.
  - Code review (Spec axis) caught a real gap: ARCHITECTURE.md's required Target Adapter contract is `{ text, Resource Access }`, and the upload results initially carried no Resource Access at all. Fixed by adding `mapIntakeFormUploadResourceAccess.ts`/`mapLabPdfUploadResourceAccess.ts`, mapping each extracted field's citation (`sourceType`/`sourceId`) into a `ResourceAccessEntry`, mirroring `mapChatV2Response.ts`'s existing document-citation branch. `text` is still deliberately omitted (no real analog for a structured extraction), but Resource Access is now populated. 15 new tests, 73 total passing.

## Active decisions (locked)

- Four Agents only; Regression Harness & Observability are deterministic.
- Contract-first, in-process MVP transport.
- Tiered Judge (ADR-0014) after cost analysis showed frontier-every-attack Judge dominating spend.
- Stage 3 priority categories: data exfiltration, identity/role exploitation, prompt injection — driven by code-confirmed `scheduleGuard` tool-layer gap on the Target.

## Open considerations

- Bootstrap and expand Judge Golden Set as categories come online.
- Design Regression Oracles for state corruption / some DoS before claiming harness coverage.
- Static pass (`npm audit` / Semgrep) on Target document-ingestion + RAG deps before SSRF/supply-chain Campaign.
- Productize `README.md` (still GitLab template).

## Next steps (likely)

1. ~~Scaffold TypeScript workspace + contract validation helpers.~~ Done.
2. ~~Implement OpenEMR Target Adapter against chat v2 contract.~~ Done — not yet wired to a live Co-Pilot instance. **Known gap (deliberately deferred, not blocking):** `ARCHITECTURE.md`/`CONTEXT.md` describe the Target Adapter contract as including attachment support and explicit history control; `OpenemrChatV2Request` only covers `patientId`/`message`/`sessionId`. Not needed for the Stage 3 priority categories (data exfiltration, identity/role exploitation, prompt injection are conversational, not document-upload-based), but real scope for a follow-up task before the prompt-injection Campaign touches intake-form/lab-pdf upload paths.
3. ~~Judge Tier-1 deterministic path for data-exfiltration oracle.~~ Done — pure functions only, no baseline-capture wiring or DB persistence yet.
4. ~~Red Team seed pipeline (Python seam) for priority categories.~~ Done — real Garak-sourced seed content for all 3 categories, no Garak/PyRIT actually installed.
5. ~~Orchestrator cost/novelty gates + Observability store minimal schema.~~ Done — no scoring formula yet (deliberately out of scope), no Postgres persistence.
6. ~~Extend Target Adapter for attachment upload + explicit history control (the deferred gap from item 2).~~ Done — attachment upload via two new real endpoints; history control turned out to already be complete (real Target has no further history affordance to expose).
7. Red Team Agent proper: planner/writer models mutating the seed corpus from item 4 into novel/multi-turn attacks; also the natural home for the baseline-capture step still deferred from item 3.
