# System Patterns — AgentForge

## Architecture shape

```
Orchestrator → Campaign assignment → Red Team → Target Adapter → Target
                                      ↓
                                   Judge → Confirmed Exploit → Documentation / Regression Harness
                                      ↓
                            Observability Layer ← Campaign Outcome / Verdict Disagreement / Regression Result
```

Exactly **four Agents** (LLM-driven). Everything else is **deterministic infrastructure**.

## Core patterns

| Pattern | Rule |
|---|---|
| Target-agnostic core | Only Target Adapter knows Target transport/API (ADR-0001) |
| Four-agent boundary | Red Team, Judge, Orchestrator, Documentation only (ADR-0002) |
| Contract-first | Versioned JSON Schemas under `/contracts`; MVP in-process calls (ADR-0003) |
| Split Red Team models | Frontier planner + smaller/less-restricted writer (ADR-0004) |
| Orchestrator loop | Deterministic score shortlist + infrequent LLM tie-break; hard cost/signal gates (ADR-0005) |
| Severity-gated human | Critical publication needs human; lower severities auto-publish (ADR-0006) |
| Seed, don't reinvent | Garak/PyRIT as seed corpus (ADR-0007) |
| Ignore Target self-report | `verificationStatus` is weak prior; log Verdict Disagreement (ADR-0008) |
| Vendored Garak seeds | Static Garak JSON loaded in-process by TypeScript (ADR-0007; ADR-0009 Python seam superseded) |
| Postgres stores | Exploit DB + harness in Postgres (ADR-0010) |
| Judge Drift halt | Golden Set / consistency / disagreement thresholds halt Campaigns (ADR-0011) |
| Oracle not Judge | Regression scored by stored Regression Oracle (ADR-0012) |
| Severity Floor | Deterministic floor can raise severity only (ADR-0013) |
| Tiered Judge | Deterministic → cheap model → frontier (ADR-0014) |
| Redacted storage | Field-level excerpts, not raw dumps (ADR-0015) |
| Novelty Floor | No-signal halt requires diversity bar first (ADR-0016) |

## Trust / write boundaries (data layer)

- Only **Judge** writes Confirmed Exploit.
- Only **Documentation** writes Vulnerability Report.
- Only **Orchestrator** starts/halts Campaigns.
- Red Team is untrusted for verdicts.

## Contract versioning

- Filename `.v1` = major; `contractVersion` is full semver (`1.0.0`).
- Additive → bump minor/patch in same file.
- Breaking → new `.v2.schema.json` + major bump; never edit `.v1` in place.

## Domain language

Canonical terms live in `CONTEXT.md` (Target, Target Adapter, Confirmed Exploit, Campaign, Regression Oracle, Novelty Floor, Judge Drift, etc.). Prefer those terms over informal synonyms in code and docs.
