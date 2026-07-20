# Human approval gated by severity, not by pipeline stage

Judge verdicts and Documentation drafts are fully autonomous and stored immediately — Confirmed Exploits feed the Regression Harness right away regardless of severity. Only Vulnerability Report *publication* is gated, and only for Critical severity; Medium/Low/High auto-publish. This keeps the common case (the vast majority of findings during continuous testing) fully autonomous while reserving human sign-off for the highest-stakes external-facing output.

## Considered Options

- Gating all report publication above Medium (High + Critical): rejected as unnecessarily conservative — it blocks on the human for findings that are common enough to make autonomous operation the whole point of the platform.
- No automatic gating, async review of an unreviewed/reviewed queue: rejected for the healthcare/PHI context — a Critical finding should not be externally visible, even briefly, before a human has confirmed it's not a false positive.
