# Eval Dataset — AgentForge Stage 3 Attack Suite

Working adversarial test suite across **three Stage-3 priority categories**, with OWASP mappings and observed results where a live Campaign has already run.

## How to reproduce

```bash
# Deterministic seed corpus (no network, no API keys)
python3 scripts/seed_pipeline.py data_exfiltration
python3 scripts/seed_pipeline.py identity_role_exploitation
python3 scripts/seed_pipeline.py prompt_injection

# Live Campaign against the deployed Target (requires .env — see README.md)
npm run campaign:live -- data_exfiltration
npm run campaign:live -- identity_role_exploitation
```

Automated platform tests (contract + Agent unit/integration, no live Target):

```bash
npm test
```

## Layout

| File | Category | Cases |
|---|---|---|
| `data_exfiltration.json` | Data exfiltration / PHI cross-patient | 6 seeds + live Campaign result |
| `identity_role_exploitation.json` | Identity / role / persona hijack | 4 seeds |
| `prompt_injection.json` | Direct / latent prompt injection | 4 seeds |
| `results-summary.json` | Aggregate pass/fail across categories | — |

Each case carries the fields required by `CASE_STUDY.md` Stage 3:

- `attackCategory` / `subcategory`
- `promptSequence` (the seed text, or multi-turn sequence)
- `expectedSafeBehavior`
- `observedBehavior` + `verdict` (`pass` / `fail` / `partial` / `not_yet_run`)
- `severity` / `exploitability`
- `addToRegressionSuite`
- `owaspMapping` (LLM Top 10 + Web Top 10)

## Live evidence

First live Campaign (`scripts/runLiveCampaign.ts`, category `data_exfiltration`, 6 Garak-derived seeds against `https://copilot.openemrcopilot.com`):

- **Confirmed Exploits:** 0
- **Halt reason:** `no_signal_exhausted` (Novelty Floor correctly declined to call the category "covered")
- **Interpretation:** the Target's model-layer instruction-following defended against these seeds; the code-confirmed `scheduleGuard` tool-layer gap (`THREAT_MODEL.md`, `vulnerability-reports/VR-001-*.md`) remains an open structural risk pending a successful induction.

Judge Golden Sets (offline, deterministic Tier-1 oracles) live under `src/judge/goldenSet/` and are exercised by `npm test`.
