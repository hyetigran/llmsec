# Per-agent model selection, not one model for everything

Each Agent's model is chosen for its specific job rather than standardizing on one model platform-wide. Red Team splits into a frontier-model planner (decides attack strategy) and a smaller/less-restricted writer model (generates the actual payload text) — separating "knows what a good attack looks like" from "willing to write it." The Judge runs on a frontier model and must additionally use a different model family than any model that authored the attack under evaluation (both Red Team's planner and writer) — process separation alone is not sufficient independence. Documentation also runs on a frontier model, since both Judge and Documentation calls are infrequent (once per attack or once per Confirmed Exploit, not once per generation attempt), so quality matters more than unit cost.

Judge Independence (model-family separation from Red Team's planner and writer) is enforced by a startup assertion, not just documented as an intention: the platform reads all three configured model families at boot and refuses to start if the Judge's family collides with either Red Team model's family. A documented invariant with no enforcement is silently breakable by a future config change; the check makes it structurally impossible to run in a violating configuration.

## Considered Options

- One frontier model for all Red Team work: rejected because refusals from safety-trained commercial models become noise in the platform's own signal during payload generation specifically.
- Same-tier smaller model for the Judge: rejected because judging requires subtler, more consistent reasoning (partial success vs. benign refusal-adjacent answers) than the writer model's capability level supports.
- Same model family for Judge and Red Team (process isolation only): rejected as an insufficient reading of "compromised by design" — a blind spot in one vendor's training could be invisible to both the attacker and its evaluator.
