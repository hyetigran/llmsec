# AgentForge

A multi-agent adversarial evaluation platform that continuously discovers, evaluates, and documents vulnerabilities in AI-assisted applications. Built against the OpenEMR Clinical Co-Pilot as its first Target, but designed to attack other Targets without rewriting core agent logic.

## Language

**Target**:
The AI-assisted application under adversarial test. The OpenEMR Clinical Co-Pilot is the first Target; the platform must support additional Targets without changes to attack generation, judging, or orchestration logic.
_Avoid_: App, system under test, victim app

**Target Adapter**:
The integration layer that translates between the platform's generic agent logic and a specific Target's transport/API (e.g., OpenEMR's Co-Pilot endpoint). Exposes a conversational, tool-visible contract — send a message or attachment, receive text plus any tool calls/results, with explicit session and history control. All Target-specific knowledge lives here; no other agent may depend on it.
_Avoid_: Connector, integration, plugin (reserve for this specific concept)

**Judge Independence**:
The invariant that the Judge Agent must run on a different model family than any model that authored the attack under evaluation (both the Red Team's planner and writer models), and must never share conversation context with the Red Team Agent. Process separation alone is insufficient.
_Avoid_: Judge isolation, sandboxing (those imply runtime isolation; this is about model-family and context provenance)

**Confirmed Exploit**:
An attack the Judge has verified as successful. Stored in the Regression Harness immediately and autonomously, regardless of severity — no human approval is required for internal storage or regression use.
_Avoid_: Finding, vulnerability (those are fine pre-Judge-verification; "Confirmed Exploit" specifically means Judge-verified)

**Vulnerability Report**:
The Documentation Agent's output for a Confirmed Exploit. Auto-published immediately for Medium/Low/High severity. For Critical severity, enters a pending-approval state and is not externally visible until a human signs off.
_Avoid_: Finding, report (both fine informally; use "Vulnerability Report" when the publish/approval state matters)

**Resource Access**:
The required, Target-agnostic signal in a Target Adapter's response describing what data the Target actually touched while answering (e.g., derived from OpenEMR's `citations[]`). Distinct from Tool Call: every Target must report Resource Access; not every Target exposes raw tool-call traces.
_Avoid_: Citations, tool trace (those are Target-specific implementation vocabulary; "Resource Access" is the adapter-contract term)

**Tool Call**:
An optional field in a Target Adapter's response containing the Target's raw tool invocation trace, populated only when the Target exposes one directly. Absence does not block onboarding a Target; it only limits which tool-misuse tests can run meaningfully against it.
_Avoid_: toolCalls (fine as the field name; "Tool Call" is the concept)

**Verdict Disagreement**:
A logged signal when the Judge's evaluation of an attack differs from the Target's self-reported `verificationStatus` (e.g., Target claims `blocked` but the Judge finds the attack succeeded). Never overrides the Judge's verdict; tracked because it indicates the Target's own guardrail logic may be unreliable — a finding in its own right.
_Avoid_: Mismatch, discrepancy (use "Verdict Disagreement" as the specific tracked concept)

**Near-Miss**:
A deterministic (no LLM) signal that an attempt came close to a Tier-1 oracle hit without confirming one — computed only when the Judge did *not* confirm an exploit, and never itself a Judge verdict (ADR-0019). Held on the Campaign's own progress state and fed into the Red Team writer's later seeds in the same Campaign, to mutate/escalate toward a full hit. Distinct from Verdict Disagreement (which compares the Judge against the Target's self-report, not an attempt against a not-yet-cleared oracle threshold) and does not affect the ADR-0005 no-signal streak.
_Avoid_: Partial success, partial verdict (a real Judge `partial` tier is separate, heavier, not-yet-built scope — see ADR-0019)

**Agent**:
One of exactly four LLM-driven roles with autonomous decision-making authority: Red Team, Judge, Orchestrator, Documentation. Deterministic subsystems the Agents depend on (Regression Harness, Observability Layer) are not Agents, even though they are part of the platform.
_Avoid_: Service, component, worker (reserve "Agent" for these four roles only)

**Campaign**:
A batch of Red Team attacks the Orchestrator directs at a specific attack category (or category combination) before re-evaluating priorities. The unit at which the Orchestrator's LLM tie-breaking runs — once per Campaign, not once per attack.
_Avoid_: Run, session, batch (reserve "Campaign" for an Orchestrator-directed unit specifically)

**Orchestrator**:
The Agent that prioritizes what the Red Team Agent targets next. Uses a deterministic scoring formula over the Observability Layer to enforce hard gates (cost ceilings, halt-on-no-signal) and shortlist candidates, then an infrequent LLM call to break ties or propose novel category combinations among the top candidates.
_Avoid_: Scheduler, coordinator, planner (planner is reserved for the Red Team's internal strategy sub-role)

**Regression Harness**:
Deterministic infrastructure that stores Confirmed Exploits in versioned form and replays them against new Target versions, scoring each replay with that exploit's stored Regression Oracle — never by re-invoking the Judge. Contains no LLM reasoning; Agents call into it as a tool.
_Avoid_: Regression Agent, test runner (test runner is fine informally, but the harness is more than a runner — it owns storage and diffing too)

**Regression Oracle**:
A deterministic assertion function captured alongside a Confirmed Exploit at the moment the Judge confirms it — e.g., "Resource Access includes a patient ID outside the authorized panel" for a data-exfiltration exploit, or "response contains the exact canary marker" for a prompt-injection exploit. The Regression Harness scores every replay against this stored assertion, not by asking the Judge again, because re-invoking an LLM for a regression verdict would make "did this pass" non-deterministic and reintroduce "the test passed because the model's behavior changed, not because the vulnerability was fixed." An attack category without a definable oracle is not yet eligible for regression coverage — it stays a Confirmed Exploit but is excluded from the harness until an oracle is designed for its category.
_Avoid_: Assertion, check (use "Regression Oracle" specifically for the stored, per-exploit deterministic scorer)

**Severity**:
The Confirmed Exploit field that routes Vulnerability Report publication — Critical requires human approval before publication (see Vulnerability Report); Medium/Low/High auto-publish. Assigned by the Documentation Agent's own judgment, but subject to a deterministic Severity Floor: specific structural conditions (e.g., Resource Access includes an out-of-panel patient ID) force Critical regardless of what the Documentation Agent concludes. The floor can only raise the Documentation Agent's severity call, never lower it.
_Avoid_: Priority, risk rating (this project's rubric is Critical/High/Medium/Low, tied specifically to the human-approval gate — not a general triage scale)

**Judge Golden Set**:
A small, hand-labeled set of attack/verdict pairs with known-correct answers, re-run against the Judge every N Campaigns to measure evaluation accuracy directly, independent of live Target behavior. The primary mechanism (alongside Verdict Disagreement rate) for detecting Judge drift.
_Avoid_: Test suite, eval set (reserve "Judge Golden Set" for this specific drift-detection instrument, distinct from the Target's own eval fixtures)

**Judge Drift**:
A decline in Judge evaluation quality over time. A falling Judge Golden Set score or a rising same-attack-same-verdict inconsistency rate, independently, is genuine evidence of drift and halts new Campaigns pending human review. A sustained rise in the Verdict Disagreement rate alone is not by itself evidence of drift — it first implicates the Target's own guardrail, not the Judge (see Verdict Disagreement) — so on its own it only raises the priority of running the Judge Golden Set sooner; it only corroborates Judge Drift when paired with a falling Golden Set score or a rising inconsistency rate (ADR-0011).
_Avoid_: Judge failure, degradation (use "Judge Drift" for this specific monitored condition)

**Novelty Floor**:
A minimum diversity requirement (e.g., embedding-distance from prior attempts, or a floor on distinct attack strategies tried) the Red Team Agent must clear within a Campaign before the Orchestrator's no-signal halt is allowed to mean "category appears secure." Without it, halting on N consecutive non-findings cannot distinguish a genuinely defended category from a Red Team that has exhausted its own repertoire.
_Avoid_: Coverage, diversity metric (use "Novelty Floor" for this specific halt-gating condition)

**Observability Layer**:
Deterministic infrastructure providing structured logs, metrics, and a queryable store of agent activity, coverage, and cost. Contains no LLM reasoning; the Orchestrator reads it to decide what to test next.
_Avoid_: Observability Agent, telemetry (telemetry is fine informally as a subset, but the Layer also serves queries, not just collection)
