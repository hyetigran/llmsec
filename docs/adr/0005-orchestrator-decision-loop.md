# Orchestrator: deterministic gates with infrequent LLM tie-breaking

The Orchestrator uses a deterministic scoring formula over the Observability Layer (open findings, untested categories, cost spent, diminishing returns) to shortlist candidate Campaigns and enforce two independent hard gates — a dollar ceiling per Campaign and a signal-based early exit (halt after N consecutive attacks with no new Confirmed Exploit or Verdict Disagreement). An LLM call runs once per Campaign, not once per attack, to break ties or propose novel category combinations among the top-scored candidates.

The signal-based early exit is gated by a Novelty Floor (ADR-0016): N consecutive non-findings only counts as "category covered" if the Red Team cleared a minimum attack-diversity bar within the Campaign, otherwise it's logged as "exhausted, not secure" and stays an open coverage gap.

## Considered Options

- Pure LLM reasoning before every attack: rejected as expensive and nondeterministic for a decision (what to test next) that needs to be reproducible and cheap to run at volume.
- Pure deterministic scoring with no LLM step: rejected because it can't reason about novel category combinations the formula's authors didn't anticipate — the exact "learning" behavior the case study asks the Orchestrator to provide.
- A single cost gate (dollar ceiling only, or signal-only): rejected because a dollar-only gate wastes budget on unproductive Campaigns that could end earlier, while a signal-only gate has no absolute backstop against runaway spend from a pathological loop that occasionally produces weak signal.
