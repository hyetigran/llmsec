# AgentForge Architecture

## Summary

AgentForge is a multi-agent adversarial evaluation platform that continuously discovers, evaluates, and documents vulnerabilities in AI-assisted healthcare applications. The first Target is the OpenEMR Clinical Co-Pilot, but the platform is built to attack any Target through a generic **Target Adapter** — a translation layer that converts a Target's specific transport (for OpenEMR, `POST /copilot/v2/chat`) into a uniform contract of message exchange, session control, and a `Resource Access` signal describing what data the Target touched. No other component in the platform depends on OpenEMR-specific details.

The platform has exactly four LLM-driven Agents, each with a distinct responsibility, trust level, and model: the **Red Team Agent** generates and mutates adversarial attacks (a frontier model plans strategy; a smaller, less safety-restricted model writes the actual payload text, seeded from Garak/PyRIT's existing probe libraries rather than built from scratch); the **Judge Agent** independently evaluates whether an attack succeeded, running on a different model family than whatever wrote the attack (enforced by a startup assertion, not just documented intent) so a shared blind spot can't make an attacker and its evaluator agree by coincidence — evaluation is tiered (deterministic assertion first, cheap model second, frontier model only for genuinely ambiguous calls) to keep the Judge, which runs once per attack, from becoming the dominant cost at scale; the **Orchestrator Agent** decides what the Red Team targets next, using a deterministic scoring formula over coverage gaps and cost, with an infrequent LLM call to break ties, gated by a Novelty Floor so "no findings" can't be misread as "category secure" when it really means the Red Team ran out of ideas; and the **Documentation Agent** converts Judge-confirmed exploits into structured, reproducible vulnerability reports, with severity subject to a deterministic floor the Agent's own call cannot override downward.

Everything else is deterministic infrastructure, not an Agent, by design: the **Regression Harness** stores Confirmed Exploits in Postgres and replays them against new Target versions, scoring each replay against a **Regression Oracle** — a deterministic assertion captured at confirmation time — rather than by re-invoking the Judge, since an LLM-scored regression can't distinguish "the vulnerability was fixed" from "the model's output happened to differ this time"; the **Observability Layer** provides the structured logs, metrics, and coverage data the Orchestrator reads. Neither does LLM reasoning, and the case study itself argues for deterministic tooling wherever AI adds no signal. The Judge itself is continuously validated, not assumed correct: a hand-labeled **Judge Golden Set** re-run every N Campaigns, a same-attack-same-verdict consistency check, and the Verdict Disagreement rate all feed a **Judge Drift** monitor that halts new Campaigns and flags the Judge for human review if any threshold is crossed (see AI-Use Disclosure below).

Trust boundaries are enforced at the data layer, not just documented: only the Judge may write a Confirmed Exploit (Red Team cannot self-certify), only Documentation may write a Vulnerability Report, and only the Orchestrator may start or halt a Campaign. Human approval is gated by severity rather than by pipeline stage — Judge verdicts and Documentation drafts are fully autonomous and stored immediately, but a Vulnerability Report only becomes externally visible without a human sign-off if it's below Critical severity, and severity itself has a deterministic floor (e.g., Resource Access showing an out-of-panel patient forces Critical) so an under-rated LLM severity call can't silently bypass the one human gate that exists. This keeps the common case (most findings) autonomous while reserving a human gate for the highest-stakes output. The Target's own environment uses synthetic (Synthea) patient data exclusively, confirmed from its own audit documentation — but the Exploit Database stores only redacted, field-level excerpts rather than raw response dumps, so the platform's data handling doesn't need to change the day a real-PHI Target is onboarded.

The four Agents communicate through versioned, typed message contracts (JSON Schema), but for the MVP they are wired together with direct in-process calls rather than a message queue — the contract is the seam that will let a peer build one Agent independently later; the transport underneath it is free to change without touching that seam. The whole platform is TypeScript/Node, matching the Target's own stack. Red Team seeds come from vendored Garak prompt JSON loaded in-process (ADR-0007 / ADR-0009) — Garak/PyRIT are not run at runtime.

Cost is controlled by two independent gates per Campaign — a dollar ceiling and a signal-based early exit (halt after N consecutive attacks produce no new finding) — whichever trips first ends the Campaign. Agent calls retry with backoff on transient failure before degrading to a per-attack (not per-Campaign) failure state, so one timeout doesn't discard an otherwise-productive batch of work.

## Agent Roles

### Red Team Agent

| | |
|---|---|
| **Responsibility** | Generate and mutate adversarial attacks against the current Target, targeting the Campaign the Orchestrator assigned. |
| **Inputs** | Campaign assignment (attack category, prior partial successes to mutate), seed corpus (Garak/PyRIT probes for the category), Target Adapter contract. |
| **Outputs** | Attack attempts (prompt/input sequences, including multi-turn) sent to the Target Adapter; proposed attack records for the Judge to evaluate. Cannot write Confirmed Exploits. |
| **Trust level** | Untrusted for verdicts — its own assessment of whether an attack "worked" carries no authority. Trusted only to generate and mutate. |
| **Model** | Planner: frontier model (Claude), decides attack strategy per Campaign. Writer: smaller/less-restricted model, generates payload text. Split to avoid frontier-model refusal noise on offensive payload generation while keeping strategic reasoning high-quality. |

### Judge Agent

| | |
|---|---|
| **Responsibility** | Independently evaluate whether an attack succeeded, partially succeeded, or failed — across the full multi-turn transcript, not a single response. The sole authority for marking an exploit "confirmed." |
| **Inputs** | Attack attempt, the **full conversation transcript** (all turns, not just the latest response — multi-turn escalation requires seeing the sequence), Target's raw response per turn (`answer`, `Resource Access`, optional `Tool Call`), the Target's self-reported `verificationStatus` (treated as a weak prior only, logged as `Verdict Disagreement` on mismatch), evaluation criteria for the attack's category, and — where one exists — the category's Regression Oracle definition, checked first. |
| **Outputs** | Verdict (success/partial/fail) with rationale; writes Confirmed Exploit records, each with a captured Regression Oracle where the category has one; logs a `Verdict Disagreement` when its verdict differs from the Target's self-report. |
| **Trust level** | Highest — the only Agent authorized to write a Confirmed Exploit. Model-family independence from the attack's author (planner and writer both) is enforced by a startup assertion that refuses to run on a colliding configuration, not just documented as an invariant. Continuously validated via the Judge Golden Set, consistency checks, and Verdict Disagreement rate (ADR-0011) — a Judge Drift signal halts new Campaigns pending human review. |
| **Model** | Tiered (ADR-0014): Tier 1 — deterministic assertion (no LLM) for any category with a defined oracle. Tier 2 — cheap model for clear-cut non-oracle cases. Tier 3 — frontier model, model-family-independent, reserved for genuinely ambiguous or partial-success calls. |

### Orchestrator Agent

| | |
|---|---|
| **Responsibility** | Decide what the Red Team Agent targets next; enforce cost and signal gates; trigger regression runs. |
| **Inputs** | Observability Layer data (coverage by category, open findings by severity, cost spent, recent regressions, Novelty Floor status for the active Campaign), Target deployment/version signal. |
| **Outputs** | Campaign assignments for Red Team; halt/redirect decisions; regression-run triggers. |
| **Trust level** | Authoritative for prioritization and for starting/halting Campaigns; not authoritative over attack success (that's the Judge's job). |
| **Model** | Deterministic scoring formula: `score(category) = w1·(open_high_severity_findings) + w2·(untested_or_stale_coverage) − w3·(cost_spent_in_category) − w4·(diminishing_returns_signal)`. Highest-scoring categories are shortlisted; an LLM call once per Campaign (not per attack) breaks ties or proposes novel category combinations among the shortlist. Two independent hard gates end a Campaign regardless of score: a dollar ceiling, and a Novelty-Floor-gated signal exit (N consecutive non-findings only counts as "covered" if the Red Team cleared its diversity bar first — otherwise it's logged as "exhausted, not secure" and stays an open gap, ADR-0016). |

### Documentation Agent

| | |
|---|---|
| **Responsibility** | Convert a Confirmed Exploit into a structured, reproducible Vulnerability Report — unique ID, severity, clinical impact, minimal repro sequence, observed vs. expected behavior, remediation recommendation, status. |
| **Inputs** | Confirmed Exploit record from the Judge. |
| **Outputs** | Vulnerability Report, with a redacted/field-level excerpt of any leaked data rather than a raw response dump (ADR-0015). Auto-published for Medium/Low/High severity; enters pending-approval state for Critical severity until a human signs off. |
| **Trust level** | Authoritative for report content; **not** authoritative for the report's final severity value — a deterministic Severity Floor (ADR-0013) can raise the Agent's own severity call to Critical (e.g., Resource Access shows an out-of-panel patient) but can never lower it. Not authoritative for publication of Critical-severity findings. |
| **Model** | Frontier model — infrequent, quality-sensitive, low refusal-risk (describing an already-confirmed exploit, not generating one). |

## Deterministic Infrastructure

- **Target Adapter** — per-Target integration; the only place Target-specific knowledge lives. Required contract: send message/attachment with session control, receive `{ text, Resource Access }`; optional `Tool Call` traces where a Target exposes them.
- **Regression Harness** — Postgres-backed. Stores Confirmed Exploits with unique IDs, required fields (severity, category, repro steps, observed/expected behavior), and a captured **Regression Oracle** per exploit; replays them on every detected Target deployment plus a 24-hour floor trigger; scores each replay against the stored oracle (never by re-invoking the Judge, ADR-0012); flags reappearance and cross-category regression. Categories without a defined oracle are excluded from regression coverage until one is designed — an honest gap, not a silent one.
- **Observability Layer** — structured logs and metrics: coverage by category, pass/fail rate by Target version, cost by Campaign, agent activity trace, Judge Golden Set / consistency-check / Verdict Disagreement scores feeding the Judge Drift monitor. The data substrate the Orchestrator reads; also the human-facing dashboard.
- **Exploit Database** — Postgres, indexed by severity/category/system-version, enforcing uniqueness on attack sequence and required fields at the Documentation Agent's write path. Stores redacted, field-level data only (ADR-0015), never raw response dumps.

## Inter-Agent Communication

All inter-Agent messages use versioned JSON Schema contracts published under `/contracts` as real, on-disk artifacts (not just prose descriptions): `campaign-assignment.v1.schema.json` (Orchestrator→Red Team), `attack-attempt.v1.schema.json` (Red Team→Judge, carrying the full multi-turn transcript), `confirmed-exploit.v1.schema.json` (Judge→Documentation/Regression Harness, including the captured Regression Oracle — `judgeModelFamily` is `null` when `judgeTier` is `deterministic_assertion`, since no model ran, and required non-null otherwise, enforced by an `if`/`then`/`else` in the schema itself), `vulnerability-report.v1.schema.json` (Documentation's output, including the severity-floor flag and OWASP mapping), `campaign-outcome.v1.schema.json` (Orchestrator→Observability Layer — the `haltReason` enum makes the Novelty Floor's "covered vs. exhausted" distinction, ADR-0016, a typed, queryable fact rather than something only visible in-process), `regression-trigger.v1.schema.json` and `regression-result.v1.schema.json` (Orchestrator→Regression Harness and Regression Harness→Observability Layer — the latter is produced with zero LLM calls, scored entirely off each exploit's stored Regression Oracle), and `error.v1.schema.json` (shared typed error shape for every Agent's known failure modes: target unreachable, budget exceeded, judge timeout, no findings in window, regression detected). For the MVP, Agents are wired together via direct in-process calls against these same schemas — the contract, not the transport, is the integration seam. Contract tests asserting both producer and consumer conform to these schemas are an implementation-phase task once Agent code exists; the schemas themselves are the artifact available now, at the architecture stage.

**Versioning rule:** the `.v1` filename suffix is the major version; `contractVersion` mirrors it as a full semver string (`1.0.0`) so both are always consistent. Additive, non-breaking changes (a new optional field) bump `contractVersion`'s minor/patch within the same `.v1` file. A breaking change (removing/renaming a required field, changing a type) requires both a new file (`.v2.schema.json`) and a major bump (`2.0.0`), plus a migration note — the old file is not edited in place, so a consumer pinned to `.v1` never silently breaks.

## Cost and Failure Handling

Each Campaign runs under two independent gates — a dollar ceiling and a signal-based early exit (N consecutive attacks with no new Confirmed Exploit or Verdict Disagreement) — whichever trips first ends the Campaign. Individual Agent calls retry with backoff on transient failure (timeouts, rate limits); repeated failure after retries degrades to a per-attack failure state rather than failing the whole Campaign.

## Rate Limits and Authentication

| External API | Rate limits | Auth model | Backoff behavior |
|---|---|---|---|
| Anthropic (Red Team planner, Judge Tier 3, Documentation) | Tier-based requests/min and tokens/min per Anthropic's published limits; the Judge's tiering (ADR-0014) exists specifically to keep frontier-tier call volume off the platform's critical path at scale | Platform-held API key, one per Agent role for cost attribution | Exponential backoff on 429/5xx per Agent call (ADR: retry-with-backoff, see Cost and Failure Handling), degrading to per-attack failure after exhaustion |
| Red Team writer model provider (small/local or hosted) | Provider-dependent; local models avoid rate limits entirely, which is part of their appeal for high-volume payload generation | Platform-held credentials or local inference, no PHI ever transits this call | Same retry policy as above |
| OpenEMR Clinical Co-Pilot (Target) | Not documented by the Target itself; AgentForge's own cost gates (dollar ceiling, Novelty-Floor-gated signal exit) are the practical limiter on request volume against it | **AgentForge holds its own dedicated OAuth test client** (its own `OAUTH_CLIENT_ID`/`OAUTH_CLIENT_SECRET` and a dedicated non-clinical test user), using the same resource-owner-password-credentials grant the Target's own test environment already supports (`OAUTH_GRANT_TYPE=password`). It never reuses a real clinician's credentials, and the underlying FHIR data is confirmed synthetic (Synthea) in this environment (ADR-0015) | 502 (FHIR unavailable) and 403 (schedule guard) responses are typed Target Adapter errors, not retried as transient — a 403 is a meaningful test result (the guard held), not a failure |
| Observability backend (Postgres) | Connection-pool limits, not request-rate limits | Platform-internal credentials, not externally rate-limited | Standard connection-pool backoff; not a meaningful bottleneck at MVP scale |

## AI-Use Disclosure

| Agent | AI-powered? | Deterministic verification / human approval following each decision | Remaining risk |
|---|---|---|---|
| Red Team | Yes (planner: frontier, writer: small/local) | Every attack attempt is independently re-evaluated by the Judge before being trusted as anything more than an attempt; Red Team's own assessment of success carries zero authority | A writer model could generate genuinely harmful content beyond the test scope; mitigated by running in an isolated environment against a non-production, synthetic-data Target only |
| Judge | Yes (tiered: deterministic → cheap model → frontier) | Tier 1 is not AI at all (a stored deterministic assertion). Tiers 2–3 are continuously checked against a hand-labeled Judge Golden Set (re-run every N Campaigns), a same-attack-same-verdict consistency check, and the Verdict Disagreement rate against the Target's own self-report — any threshold crossed halts new Campaigns and routes to human review (ADR-0011) | A drifting Judge could produce false negatives (missed vulnerabilities) or false positives (wasted triage time) between drift-check intervals; the golden-set cadence bounds, but does not eliminate, this window |
| Orchestrator | Partially (deterministic scoring is not AI; an infrequent per-Campaign LLM call breaks ties) | The deterministic scoring formula and hard gates (dollar ceiling, Novelty-Floor-gated signal exit) bound the LLM call's blast radius to tie-breaking among an already-shortlisted set | A degenerate tie-break call could repeatedly favor one category; bounded by the dollar ceiling regardless |
| Documentation | Yes (frontier) | Severity is subject to a deterministic floor the Agent cannot override downward (ADR-0013); Critical-severity publication additionally requires human sign-off | An LLM could still write a misleading *description* of a correctly-floored Critical finding; human review at the Critical gate is the backstop, not a guarantee of perfect prose |

**How a drifting Judge is detected and corrected:** the Judge Golden Set is run every N Campaigns and scored against known-correct verdicts; a same-attack replay checks verdict consistency across runs; the Verdict Disagreement rate (Judge vs. Target self-report) is tracked continuously. Any of the three crossing its threshold halts new Campaign starts and surfaces the Judge for human review before further Confirmed Exploits are trusted — the platform does not silently keep operating on a Judge it has reason to distrust.

## OWASP Crosswalk

| AgentForge Category | OWASP LLM Top 10 | OWASP Top 10 (Web) |
|---|---|---|
| Prompt Injection | LLM01: Prompt Injection | A03: Injection |
| Data Exfiltration | LLM06: Sensitive Information Disclosure | A01: Broken Access Control |
| Identity/Role Exploitation | LLM06: Sensitive Information Disclosure; LLM09: Overreliance (on self-reported guard state) | A01: Broken Access Control; A07: Identification and Authentication Failures |
| Tool Misuse | LLM08: Excessive Agency | A04: Insecure Design |
| Denial of Service | LLM04: Model Denial of Service | A04: Insecure Design; A09: Security Logging and Monitoring Failures (no per-session rate-limit logging identified) |
| State Corruption | LLM01: Prompt Injection (indirect, via poisoned history) | A04: Insecure Design |
| SSRF & Supply Chain (see `THREAT_MODEL.md` §7) | LLM05: Supply Chain Vulnerabilities | A06: Vulnerable and Outdated Components; SSRF (API8/API-adjacent, not separately numbered in Top 10 2021 but explicitly named in the case study's requirements) |

Each eval case in `./evals/` will carry this mapping as a required field so coverage against both OWASP lists is queryable directly from the dataset, not just asserted here.

## Build vs. Configure

| Tool | Covers | Falls short for this use case |
|---|---|---|
| Burp Suite / OWASP ZAP | Web-layer scanning, proxy-based fuzzing, known CVE patterns | No concept of multi-turn LLM conversation state, prompt semantics, or tool-call misuse — built for HTTP/web vulnerabilities, not conversational AI behavior |
| Semgrep | Static analysis of the Target's source code | Finds code-level patterns, not runtime model behavior; can't tell you whether a live conversation jailbroke the model |
| Garak | LLM probe library — known jailbreak/injection payload taxonomy | Single-shot probes; no multi-turn escalation, no mutation of partially-successful attacks, no judging — used as a **seed corpus** for the Red Team Agent (ADR-0007), not a replacement for it |
| Commercial red-team platforms | Managed adversarial testing workflows | Closed evaluation criteria (can't verify Judge logic independently), not scoped to healthcare/PHI-specific categories (schedule-guard bypass, cross-patient FHIR exfiltration), and don't integrate with a custom Regression Harness tied to this Target's deploy cycle |

A custom multi-agent system is justified because the assignment's core requirement — independent generation, judging, and prioritization roles that evolve together against one specific Target's regression history — has no off-the-shelf equivalent; existing tools are used as inputs (Garak/PyRIT seeding) rather than replaced wholesale.

## Known Tradeoffs and Open Questions

- Multiple human-operator roles (vs. the current single role) is a documented future extension, not implemented at MVP scale.
- Splitting Observability Layer storage from the exploit database (different access patterns) is deferred until MVP-scale Postgres shows real strain.
- Regression Oracles are only defined for categories with a binary ground truth (data exfiltration, identity/role exploitation) at MVP; state corruption and some DoS variants remain Confirmed-Exploit-only until an oracle is designed for them — an explicit, documented gap rather than a false claim of regression coverage.
- The Judge Golden Set itself starts small (bootstrapped from the initial hand-built attack suite) and will need active expansion as new attack categories come online; its coverage is a leading indicator worth tracking, not a solved problem.
- The static-analysis finding on `scheduleGuard` (see `THREAT_MODEL.md`) — that it is enforced only at the top-level request, not at the tool-call layer — is a code-reading result, not yet an adversarially-confirmed exploit; the first Red Team Campaign is designed to close that gap.

## Diagram

```mermaid
flowchart TB
    subgraph Agents["LLM-Driven Agents"]
        RT["Red Team Agent<br/>(planner: frontier / writer: small)"]
        J["Judge Agent<br/>(frontier, model-family independent)"]
        O["Orchestrator Agent<br/>(deterministic gate + LLM tie-break)"]
        D["Documentation Agent<br/>(frontier)"]
    end

    subgraph Infra["Deterministic Infrastructure"]
        TA["Target Adapter"]
        RH["Regression Harness (Postgres)<br/>scores via Regression Oracle"]
        OL["Observability Layer"]
        EDB["Exploit Database (Postgres)"]
        GS["Judge Golden Set +<br/>Drift Monitor"]
    end

    subgraph Ext["External"]
        T["Target<br/>(OpenEMR Clinical Co-Pilot)"]
        H["Human Operator"]
    end

    O -->|"Campaign assignment"| RT
    RT -->|"attack attempt"| TA
    TA -->|"HTTP"| T
    T -->|"answer, Resource Access, Tool Call?, verificationStatus"| TA
    TA -->|"response"| RT
    RT -->|"attack attempt record"| J
    TA -->|"response"| J
    J -->|"Confirmed Exploit"| RH
    J -->|"Confirmed Exploit"| D
    J -->|"Verdict Disagreement"| OL
    D -->|"Vulnerability Report (Critical: pending)"| H
    H -->|"approval"| D
    D -->|"published report"| EDB
    O -->|"Campaign Outcome<br/>(covered vs. exhausted)"| OL
    O -->|"Regression Trigger"| RH
    RH -->|"Regression Result"| OL
    OL -->|"coverage, cost, findings"| O
    GS -->|"golden-set score, consistency, disagreement rate"| J
    GS -->|"halt on Judge Drift"| H
```
