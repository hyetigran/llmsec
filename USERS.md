# Users — AgentForge

AgentForge is not a tool a clinician or patient ever touches directly. Its users sit on the security/engineering side of an organization running an AI-assisted clinical application — in this case, OpenEMR's Clinical Co-Pilot. This document names who they are, what they do with the platform, and why automating their workflow (rather than leaving it manual) is the right call.

## 1. Application Security Engineer (primary user)

**Who they are:** The person responsible for continuously assessing the Co-Pilot's security posture — the role AgentForge is built to serve first and most directly.

**Workflow without AgentForge:** Manual prompting against the Target, a static list of known-bad payloads, ad hoc note-taking about what worked. Re-testing after every deploy is expensive enough that it mostly doesn't happen, so regressions ship silently. Coverage is whatever the engineer remembers to try, not what's actually been tried.

**Workflow with AgentForge:**
1. Reads the Orchestrator's coverage dashboard (Observability Layer) to see which attack categories are stale, which have open Critical findings, and where cost is being spent without signal.
2. Lets the Orchestrator assign and run Campaigns autonomously against the priority categories (`ARCHITECTURE.md`'s Stage-3 set: data exfiltration, identity/role exploitation, prompt injection), instead of hand-picking what to try next.
3. Reviews Confirmed Exploits and their Vulnerability Reports — each one arrives with a minimal reproduction sequence, observed-vs-expected behavior, and a remediation recommendation, so triage doesn't require re-deriving the exploit from scratch.
4. Approves or rejects Critical-severity reports before they publish (the one point where the platform stops and asks a human — ADR-0006).
5. Triggers regression runs after every Target deploy and trusts that a "pass" means the deterministic Regression Oracle re-checked the original exploit, not that an LLM was asked again and produced a different-looking but equally wrong answer.

**Why automation is the right call here:** The case study's own framing is the justification — "the concern is whether the system can continuously identify, evaluate, and defend against new attack techniques as the platform evolves." A human re-running the same dozen payloads by hand cannot keep pace with a Red Team Agent that mutates and escalates a partially-successful attack into ten variants in minutes, nor can they consistently apply the same evaluation criteria across hundreds of attempts the way a schema-constrained Judge can. The engineer's time is worth spending on triage and remediation judgment calls — the parts genuinely requiring human judgment — not on generating attack text or manually diffing two chatbot responses to decide if a boundary was crossed.

## 2. Engineering Team / Co-Pilot Maintainers

**Who they are:** The developers who own the Clinical Co-Pilot codebase and are on the hook for fixing whatever the security engineer's triage surfaces.

**Workflow with AgentForge:** They receive a Vulnerability Report, not a Slack message summarizing a manual test session. The report's bar (`ARCHITECTURE.md`, Documentation Agent) is that "a senior security engineer could reproduce, validate, and fix the vulnerability based solely on what the agent writes" — a unique ID, severity, clinical impact, a minimal repro sequence, observed vs. expected behavior, and a remediation recommendation. After shipping a fix, they don't have to manually re-run the original exploit and every category it might have touched — the Regression Harness does that automatically against the stored Regression Oracle, and flags if the fix broke a different category.

**Why automation is the right call here:** Without a Regression Harness, "did the fix actually work" is a question re-answered by hand, imperfectly, every time — and "did it also break something else" often isn't asked at all. Deterministic, oracle-scored regression removes the ambiguity the case study calls out directly: "A test that passes because the model's behavior changed — not because the vulnerability was actually fixed — is worse than no test at all."

## 3. Security/Compliance Stakeholder (CISO-equivalent)

**Who they are:** The person deciding whether to trust this platform with continuous testing of systems clinicians depend on — the audience the case study explicitly names as the standard to build to ("the one you could defend in front of a hospital CISO").

**Workflow with AgentForge:** They don't run Campaigns or read individual transcripts. They read the Observability Layer's aggregate view (coverage by category, pass/fail trend by Target version, cost trend, Judge Drift status) and the audit trail behind any given Confirmed Exploit — which model authored the attack, which model judged it, whether Judge Independence held, whether the Judge itself has been validated against its Golden Set recently. They rely on the Critical-approval gate as evidence that the platform doesn't autonomously publish its highest-stakes findings without a human in the loop, and on the Judge Drift monitor as evidence that the platform's own evaluator is continuously checked, not trusted blindly forever.

**Why automation is the right call here:** This user's actual requirement isn't "more automation" — it's *trustworthy* automation with a legible audit trail. That's precisely why the platform is built the way it is: Judge Independence enforced at startup (not just documented), a Severity Floor that can only raise a call to Critical (never quietly lower one), and a Judge Drift monitor with its own hand-labeled Golden Set, rather than an unvalidated LLM judging its own kind of system indefinitely. A stakeholder who has to take "trust me" from a black-box automated pipeline can't defend that pipeline to their own leadership; one who can point to a deterministic Regression Oracle, a versioned contract, and a documented halt condition can.

## Non-users (explicitly out of scope for now)

- **Clinicians and patients** — never interact with AgentForge; it operates entirely against the Co-Pilot from outside, the same as any external adversary would.
- **Multiple concurrent human operators / role-based access control** — `projectbrief.md` explicitly scopes this out of the MVP ("Multiple human-operator roles"). Today's approval gate assumes one accountable reviewer, not a team with differentiated permissions.
