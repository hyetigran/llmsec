# Product Context — AgentForge

## Why it exists

Off-the-shelf scanners (Burp/ZAP, Semgrep, Garak alone, commercial red-team platforms) do not cover multi-turn LLM conversation state, healthcare/PHI-specific categories, independent judging, or a regression harness tied to Target deploys. AgentForge exists to close that gap against OpenEMR Clinical Co-Pilot first, then other Targets via adapters.

## Problems it solves

- **Self-certifying attackers** — Red Team cannot declare its own success; only the Judge writes Confirmed Exploits.
- **Judge/attacker shared blind spots** — Judge Independence (model-family + context separation) enforced at startup.
- **Non-deterministic regression** — replays scored by stored Regression Oracles, not by re-asking an LLM.
- **Silent under-severity** — Severity Floor can raise Documentation's call to Critical; never lower it.
- **"Secure" vs "exhausted"** — Novelty Floor gates the Orchestrator's no-signal halt so repertoire exhaustion is not misread as coverage.

## How it should work (user-facing outcomes)

1. Orchestrator assigns a Campaign (category + constraints).
2. Red Team generates/mutates attacks via Target Adapter; Judge evaluates full multi-turn transcripts.
3. Confirmed Exploits land in Regression Harness + Documentation path immediately.
4. Vulnerability Reports auto-publish for Low/Medium/High; Critical waits for human approval.
5. Observability feeds cost/coverage/drift signals back into Orchestrator prioritization.

## Experience goals

- Operators trust Confirmed Exploits and Critical gates more than raw LLM narrative.
- Adding a Target means writing an adapter, not rewriting Agents.
- Cost stays bounded per Campaign (dollar ceiling + Novelty-Floor-gated signal exit).
- Synthetic/demo PHI in current Target env; platform stores redacted field-level excerpts only so real-PHI Targets don't force a redesign.
