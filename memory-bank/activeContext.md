# Active Context — AgentForge

## Current focus

Architecture phase is defensible; scaffold, contract validation, the OpenEMR Target Adapter, the Judge's Tier-1 data-exfiltration path, the Red Team seed pipeline, the Orchestrator's cost/novelty gates, and the Red Team Agent's attack-generation/execution core are done. **The planner/writer models themselves are still stubs at the collaborator seam** — no real LLM provider is wired in yet (see item 7 below) — and the Orchestrator's scoring formula, Documentation, and the Judge's orchestration/model-tiers beyond Tier 1 don't exist yet either.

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
- Implemented the Red Team Agent's attack-generation/execution core (`src/red-team/`), item 7. Confirmed from ARCHITECTURE.md's Red Team row and COST_ANALYSIS.md's amortization math that the planner runs **once per Campaign** (frontier model, decides an overall turn-by-turn strategy), not once per attack — the writer runs per turn, per attempt, applying that shared strategy to a specific seed. Built: `campaignStrategy.ts`/`writeAttackTurn.ts` (the planner/writer collaborator types), `sendAttackMessage.ts` (Red Team's own minimal Target-agnostic seam per ADR-0001, not a direct OpenEMR import), `captureBaselineResourceIds.ts` (closes the item-3 baseline-capture gap — Red Team calls the Target with an innocuous chart-summary turn immediately before attacking, and the Judge's out-of-panel oracle diffs against exactly that set), and `runAttackAttempt.ts` (executes a strategy's turn plan against the Target turn-by-turn over one continued session, feeding each turn's own history to the writer for multi-turn adaptiveness, and assembles a real `attack-attempt` contract payload — validated by a dedicated contract test). A Target rejection (e.g. `schedule_guard`) mid-attempt ends escalation early but keeps the turns that already succeeded; a rejection on the very first turn throws, since the contract requires a non-empty transcript.
  - **Deliberately not built**: a real LLM-backed implementation of the planner/writer collaborators. No API key is configured in this environment, and — more importantly — COST_ANALYSIS.md itself still lists the writer model's provider as an open, unresolved choice ("small/local or hosted... provider-dependent, no PHI ever transits this call"). Picking a specific "less safety-restricted" model/vendor for payload generation is a values-laden call for whoever owns this platform, not something to default silently inside an implementation task. Tracked as backlog, same as the Target Adapter's live-wiring gap has stayed open (harmlessly) since item 2. 10 new tests, 68 total passing.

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
6. Extend Target Adapter for attachment upload + explicit history control (the deferred gap from item 2).
7. ~~Red Team Agent proper: planner/writer models mutating the seed corpus from item 4 into novel/multi-turn attacks; also the natural home for the baseline-capture step still deferred from item 3.~~ Done — attack-generation/execution core built and tested against stub planner/writer collaborators; real LLM provider wiring deliberately deferred (see above).
8. Wire a real LLM provider behind the planner/writer collaborator seam from item 7 (needs an explicit model/vendor decision for the writer specifically, given its "less safety-restricted" brief) — natural next step once that choice is made, alongside starting the Judge's Tier 2/3 model-backed evaluation and the Orchestrator's scoring formula.
