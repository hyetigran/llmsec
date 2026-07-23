# Tech Context — AgentForge

## Stack (planned / decided)

| Layer | Choice |
|---|---|
| Platform language | TypeScript / Node (matches Target stack; ADR-0009) |
| Seed generation | In-process TypeScript load of vendored Garak JSON (ADR-0007, ADR-0009 superseded Python seam) |
| Inter-agent messages | Versioned JSON Schema contracts in `/contracts` |
| Agent wiring (MVP) | Direct in-process calls against those schemas |
| Persistence | Postgres (Exploit Database + Regression Harness; Observability store) |
| First Target | OpenEMR Clinical Co-Pilot — `POST /copilot/v2/chat` via Target Adapter |
| Target auth | Dedicated OAuth test client (password grant); never real clinician credentials |
| Target data | Synthetic Synthea/demo patients only in current env |

## External APIs

- Anthropic (Red Team planner, Judge Tier 3, Documentation) — platform API keys per Agent role for cost attribution.
- Red Team writer — small/local or hosted; no PHI on this path.
- OpenEMR Co-Pilot — Target; 403 schedule-guard is a meaningful test result, not a transient retry.
- Postgres — connection-pool limits, not request-rate limits.

## Repo layout (current)

```
/
├── ARCHITECTURE.md, CONTEXT.md, THREAT_MODEL.md, COST_ANALYSIS.md, CASE_STUDY.md
├── contracts/          # *.v1.schema.json
├── docs/adr/           # ADR-0001 … ADR-0016
├── memory-bank/        # Cursor session continuity
└── README.md           # GitLab template (not yet productized)
```

No application `src/` yet — architecture phase.

## Constraints

- Judge model family must differ from Red Team planner and writer (startup assertion).
- Contract tests (producer/consumer schema conformance) deferred until Agent code exists.
- Regression Oracles required for harness eligibility; categories without oracles stay Confirmed-Exploit-only.
- Cost gates: per-Campaign dollar ceiling + Novelty-Floor-gated signal exit.

## Dev setup (when implementation starts)

Expected: Node/TS toolchain, Postgres, Anthropic (and optional writer-provider) credentials, Target OAuth test client env vars. Garak seed JSON is vendored — no Python env required.
