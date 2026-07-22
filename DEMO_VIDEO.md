# Demo Video Shot List (3–5 minutes)

Record this before submitting. One take is fine; talk over a terminal + a few open docs.

## Suggested outline (~4:00)

| Time | What to show | What to say |
|---|---|---|
| 0:00–0:30 | `README.md` — deployed URLs | "AgentForge is a four-agent adversarial platform. Target is the live OpenEMR Clinical Co-Pilot at copilot.openemrcopilot.com." |
| 0:30–1:00 | `THREAT_MODEL.md` summary + VR-001 | "Highest-leverage finding is code-confirmed: scheduleGuard runs once at the request layer, never again at tool execution. That's why we prioritize data exfiltration and identity/role." |
| 1:00–1:45 | `ARCHITECTURE.md` diagram / agent table | "Exactly four Agents. Only Judge writes Confirmed Exploits. Only Documentation writes Vulnerability Reports. Orchestrator owns Campaign start/halt and cost/novelty gates. Contracts are versioned JSON Schema under /contracts." |
| 1:45–2:45 | Terminal: `npm run campaign:live` | "This is a real Campaign — Anthropic planner/writer, real HTTP to the deployed sidecar, deterministic Judge Tier-1 oracle. First run: 0 confirmed, halted on no_signal_exhausted — Target defended these seeds; Novelty Floor correctly refused to call the category covered." |
| 2:45–3:30 | `evals/results-summary.json` + open one category file | "Stage 3 hard gate: working eval suite across three categories with OWASP mappings and observed live results where we have them." |
| 3:30–4:00 | `vulnerability-reports/VR-001` (skim) | "Three Vulnerability Reports in the Documentation Agent's required shape. VR-001–003 are code-confirmed structural findings; adversarial confirmation is the next Campaign loop, not a claim we fake for the demo." |
| Optional +0:30 | `npm test` green tally | "227 automated tests; every external collaborator is stubbed in CI — live spend only via campaign:live." |

## Do / don't

- **Do** show the live URL and a real Campaign starting (even if it takes a minute).
- **Do** be honest that live attacks haven't confirmed an exploit yet — the structural finding is still real.
- **Don't** spend time on Memory Bank, ADRs beyond a one-liner, or unfinished Postgres/Regression Harness work.

## Recording tips

- Terminal font large; hide `.env` / API keys.
- If `campaign:live` is too slow for the take, paste a prior outcome JSON and say "recorded from the live run against the deployed Target."
