# Judge drift detection via golden set, consistency checks, and Verdict Disagreement rate

The Judge is the platform's trust anchor — every Confirmed Exploit, every Vulnerability Report, and every regression result depends on its verdicts being right. "We'll validate it later" is not an acceptable answer for a component this load-bearing, so a lightweight validation mechanism is defined for MVP rather than deferred: (1) a small hand-labeled **Judge Golden Set** of attack/verdict pairs re-run every N Campaigns to measure accuracy directly; (2) a same-attack-same-verdict consistency check — replaying an identical attack against the Judge and comparing verdicts across runs; (3) the **Verdict Disagreement** rate (already logged per ADR-0008) wired to an actual drift-detection loop rather than left as an inert log field. Any of the three crossing a threshold halts new Campaigns and flags the Judge for human review before further Confirmed Exploits are trusted.

## Considered Options

- Deferring Judge validation to a full labeled dataset built later: rejected — a security platform whose evaluator is unvalidated cannot be defended to a CISO, and the case study names this exact failure mode three separate times.
- Logging Verdict Disagreement without connecting it to any action: rejected as collecting a drift signal and then ignoring it, which is worse than not collecting it — it creates the appearance of a safeguard with none of the substance.
