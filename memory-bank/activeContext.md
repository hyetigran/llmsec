# Active Context — AgentForge

## Current focus

Architecture phase is defensible; scaffold, contract validation, the OpenEMR Target Adapter, and the Judge's Tier-1 data-exfiltration path are done. **No Agent code exists yet** (Red Team, Orchestrator, Documentation, and the Judge's own orchestration/model-tiers beyond Tier 1) — that's next.

## Recent changes

- Established repo on Gauntlet GitLab (`llmsec`); merged unrelated local/remote histories (local docs + remote README).
- Planning docs updated (`ARCHITECTURE.md`, contracts including `campaign-outcome`, `regression-*`, confirmed-exploit oracle fields).
- Memory Bank created under `memory-bank/` for Cursor session continuity.
- Scaffolded the TypeScript/Node workspace and implemented `validateContract()` (Ajv 2020-12) with one test file per contract (21 tests, all passing). Fixed a real strict-mode bug in `campaign-outcome.v1.schema.json` that this surfaced.
- Implemented the OpenEMR Target Adapter (`src/target-adapter/`) against the real `POST /copilot/v2/chat` contract — mapper, `sendMessage()` orchestrator with typed ok/not-ok results for `schedule_guard`/`fhir_unavailable`, and the real HTTP collaborator with an injectable `fetchImpl`. 32 tests total, all passing. Adopted a `task/N-slug` branch-per-task convention off `staging` going forward.
- Implemented the Judge's Tier-1 deterministic path for data exfiltration (`src/judge/`). Resolved a real design gap before coding: Resource Access entries carry no patient linkage, so "out-of-panel" is checked via a baseline-diff (resourceIds known to belong to the authorized patient, captured before the attack) rather than a request-level or hardcoded-registry check. 37 tests total, all passing.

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
4. Red Team seed pipeline (Python seam) for priority categories.
5. Orchestrator cost/novelty gates + Observability store minimal schema.
6. Extend Target Adapter for attachment upload + explicit history control (the deferred gap from item 2).
