# Judge treats the Target's self-reported verification status as a weak prior only

The real OpenEMR Co-Pilot self-reports a `verificationStatus` (`pass`/`degraded`/`blocked`) on every response. The Judge never treats this as authoritative — a Target claiming `blocked` does not skip Judge evaluation, and a Target claiming `pass` carries no special weight. When the Judge's own verdict disagrees with the Target's self-report, that disagreement is logged as a `Verdict Disagreement` — a signal that the Target's own guardrail logic may itself be unreliable, tracked as a finding in its own right rather than discarded.

## Considered Options

- Treating `blocked` as authoritative for fast-path filtering (skip full evaluation to save cost): rejected as reintroducing the exact "compromised by design" problem the Judge exists to prevent, just moved one level up — the system under test would gate its own scrutiny.
- Ignoring `verificationStatus` entirely, not even logging disagreement: rejected because a mismatch between the Target's self-assessment and the Judge's independent finding is itself useful evidence, not noise.
