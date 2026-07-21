# Active Context — AgentForge

## Current focus

Architecture / planning phase complete enough to defend: ubiquitous language, architecture, threat model, cost analysis, 16 ADRs, and versioned contracts on disk. **No Agent or infrastructure code has been implemented yet.**

## Recent changes

- Established repo on Gauntlet GitLab (`llmsec`); merged unrelated local/remote histories (local docs + remote README).
- Planning docs updated (`ARCHITECTURE.md`, contracts including `campaign-outcome`, `regression-*`, confirmed-exploit oracle fields).
- Memory Bank created under `memory-bank/` for Cursor session continuity.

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
- First implementation slice: scaffolding (TS project, Postgres, contract validation) vs. Target Adapter spike vs. Judge Tier-1 oracle path — not yet chosen.

## Next steps (likely)

1. Scaffold TypeScript workspace + contract validation helpers.
2. Implement OpenEMR Target Adapter against chat v2 contract.
3. Judge Tier-1 deterministic path for data-exfiltration oracle (“Resource Access includes out-of-panel patient ID”).
4. Red Team seed pipeline (Python seam) for priority categories.
5. Orchestrator cost/novelty gates + Observability store minimal schema.
