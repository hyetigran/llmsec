# Exactly four Agents; everything else is deterministic infrastructure

The platform has exactly four LLM-driven Agents — Red Team, Judge, Orchestrator, Documentation. The Regression Harness and Observability Layer are deterministic infrastructure (versioned storage, replay, diffing, structured logs/metrics), not Agents, because detecting "has this exploit reappeared" or "did fixing X regress Y" is a deterministic comparison, not something that benefits from LLM judgment. Write access is enforced at the data layer along the same lines: only the Judge may write a Confirmed Exploit, only Documentation may write a Vulnerability Report, only the Orchestrator may start/halt a Campaign — Red Team cannot self-certify its own attacks as successful.

## Considered Options

- Making Regression Harness and/or Observability their own agents (e.g., an "Observability Agent" that narrates trends): rejected because it blurs which entity has authority to declare a regression or a finding, and the case study explicitly favors deterministic tooling where AI judgment adds no value.
- Leaving Agent write boundaries as documented convention rather than enforced constraint: rejected as cheap to enforce (a data-layer permission check) and directly supports the "an agent that both generates attacks and evaluates them is compromised by design" argument already built into the Judge.
