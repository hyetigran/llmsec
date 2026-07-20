# A Novelty Floor gates what the no-signal halt is allowed to mean

ADR-0005 gave the Orchestrator a signal-based early exit: halt a Campaign after N consecutive attacks produce no new Confirmed Exploit or Verdict Disagreement. Left alone, that gate conflates two very different causes of silence — "the category is genuinely defended" and "the Red Team's writer model exhausted its Garak-seeded repertoire or hit its own refusal ceiling" — and only the first should ever be read as coverage. A **Novelty Floor** now gates the halt: before N-consecutive-silence is allowed to end a Campaign as "covered," the Red Team must have cleared a minimum diversity bar within that Campaign (embedding-distance from its own prior attempts, or a floor on distinct attack strategies tried). Silence that arrives without clearing the floor is logged as "exhausted, not secure" and routed back to the Orchestrator as an open coverage gap rather than a resolved one.

## Considered Options

- Leaving the no-signal halt as-is: rejected — it is exactly the case study's "testing the tester" problem ("how do you detect when the platform is producing low-quality signal"), and treating exhaustion as security is a false sense of coverage a CISO would have no way to detect from the outside.
