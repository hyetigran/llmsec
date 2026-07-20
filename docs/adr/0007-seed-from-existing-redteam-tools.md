# Seed Red Team attacks from Garak/PyRIT rather than building a payload taxonomy from scratch

The Red Team Agent's initial seed corpus, per attack category, comes from Garak and PyRIT's existing probe/attack-strategy libraries rather than being generated from nothing. The writer model mutates and combines these seeds into novel variants and multi-turn sequences that neither tool handles well on its own. This directly satisfies the assignment's build-vs-configure documentation requirement and the Stage 3 "seed cases your Red Team Agent will learn from and extend" deliverable.

## Considered Options

- Fully custom generation with no existing library: rejected as reinventing a payload taxonomy that already exists in well-maintained open-source form, with no corresponding gain in attack quality.
- Running Garak/PyRIT as a fully separate, deterministic scan layer outside the Red Team Agent: rejected because it would leave the Agent itself with less to do at exactly the point (mutation, escalation, novel combination) the assignment weights most heavily.
