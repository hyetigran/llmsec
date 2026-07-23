# TypeScript/Node platform stack (Python Garak/PyRIT seam superseded)

AgentForge is built in TypeScript/Node, matching the OpenEMR Clinical Co-Pilot's own stack, even though the two are independent repos communicating only over HTTP.

## Status

**Superseded in practice.** ADR-0007 still seeds the Red Team from Garak/PyRIT *content*, but that content is vendored as static JSON under `packages/core/seed-data/garak/` and loaded in-process by TypeScript (`getSeedAttacks`). Garak/PyRIT are not installed or invoked at runtime. The original Python subprocess seam (`scripts/seed_pipeline.py`) was removed after live Campaigns moved onto Vercel Workflow (no `python3` in the serverless runtime) and after it became clear the seam only ever read already-vendored JSON.

## Original decision (historical)

Garak and PyRIT (ADR-0007) are Python-native, so Red Team's seed-generation step was designed to shell out to a Python subprocess — a narrow, explicit boundary rather than a pervasive one.

## Considered Options

- Building AgentForge in Python to match Garak/PyRIT natively: rejected because it would trade one narrow subprocess seam for a full second-language context switch across the whole platform, for a benefit (native imports for one seeding step) that doesn't extend to the rest of the system.
- Keeping a Python subprocess that only reads vendored JSON: rejected once core runs on Vercel Workflow; the subprocess added a runtime dependency without importing Garak/PyRIT.
- Loading vendored Garak JSON in TypeScript (current): accepted — same seed content, works in CLI and Workflow steps, no Python on the production path.
