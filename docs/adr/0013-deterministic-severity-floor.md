# A deterministic Severity Floor overrides the Documentation Agent's severity call, upward only

Severity is what routes a Vulnerability Report to the one human-approval gate the platform has (ADR-0006, Critical-only), but severity itself was going to be assigned entirely by an LLM (the Documentation Agent) with no backstop — an under-rated Critical finding (LLM calls it High) would auto-publish the highest-stakes class of finding with zero review, and the failure direction is the unsafe one. A deterministic Severity Floor now sits alongside the Documentation Agent's assessment: specific structural conditions on the Confirmed Exploit (starting with "Resource Access includes a patient ID outside the authorized panel") force Critical regardless of what the Documentation Agent concludes. The floor is one-directional — it can raise the Documentation Agent's call to Critical, never lower a Critical call to something else.

## Considered Options

- Trusting the Documentation Agent's severity call unconditionally: rejected because the one place the platform has a human safety net (Critical-severity gating) would be silently bypassable by the exact LLM the net exists to check.
- A floor that both raises and lowers severity: rejected — allowing the floor to downgrade would let a deterministic rule suppress a human review the Documentation Agent correctly flagged, which is the opposite failure mode from the one being fixed.
