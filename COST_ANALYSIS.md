# AgentForge Cost Analysis

## Actual Dev Spend

**Partial — first live Campaign has run, but per-Agent token metering is not yet wired.**

| Item | Status |
|---|---|
| First live Campaign (`data_exfiltration`, 6 Garak seeds, deployed Target) | Completed via `scripts/runLiveCampaign.ts` — 0 Confirmed Exploits, halt `no_signal_exhausted` |
| Planner / writer / Documentation Anthropic calls | Real API traffic incurred on that run; exact `$` not logged yet (`runCampaign`'s `costPerAttemptUSD` is still a caller-supplied estimate, not `usage.input_tokens`/`output_tokens`) |
| Judge Tier-1 (data_exfiltration / identity_role) | $0 by design (deterministic oracle, ADR-0014) |
| Automated test suite | $0 — all Anthropic/Target collaborators stubbed |

Until Observability records real token usage, treat Anthropic console invoices for the `LLMSEC_*` keys as the source of truth for actuals, and the projections below as the scaling model.

## Methodology

The naive version of this analysis is cost-per-token × number of test runs. That version is wrong for this platform for three reasons the projection below makes explicit: (1) the four Agents are not called with equal frequency — Red Team's expensive (frontier planner) call happens once per Campaign, not once per attack, while the Judge was originally specified to run a frontier model on *every* attack; (2) a meaningful share of total cost at scale is not LLM inference at all — human review time at the Critical-severity gate and Postgres infrastructure both scale with volume in ways token-cost math ignores; (3) the cost profile itself is not fixed — ADR-0014's tiered Judge changes which of these terms dominates, and that change only becomes visible by actually projecting it across scale, not by reasoning about it in the abstract.

All unit costs below are illustrative, order-of-magnitude planning assumptions (roughly consistent with current frontier/small-model API pricing), not vendor-quoted figures — the point is the *shape* of the cost curve and which component dominates it, not a precise dollar prediction.

| Component | Assumed unit cost | Frequency |
|---|---|---|
| Red Team writer (small/local model) | $0.002 / attack | Every attack |
| Red Team planner (frontier) | $0.10 / Campaign | Once per Campaign (~20 attacks/Campaign assumed) → $0.005/attack amortized |
| Judge — Tier 1 (deterministic assertion) | $0 | Resolves ~70% of attacks in the priority (oracle-defined) categories once mature |
| Judge — Tier 2 (cheap model) | $0.005 / attack | ~20% of attacks |
| Judge — Tier 3 (frontier, model-family-independent) | $0.05 / attack | ~10% of attacks (genuinely ambiguous/partial-success calls only) |
| Documentation Agent (frontier) | $0.08 / Confirmed Exploit | Only on the ~3% of attacks assumed to confirm (conservative rate for a platform testing an already-somewhat-defended Target) |
| Human review (Critical-severity gate) | ~$37.50 / Critical finding (15 min at a $150/hr fully-loaded rate) | Only on Critical-severity Vulnerability Reports |
| Postgres (Exploit DB + Observability Layer) | Flat hosting cost until read/write volume requires read replicas or partitioning | Infrastructure, not per-run |

## The Judge-Dominance Finding

Comparing the platform **as originally specified** (Judge always frontier, ADR-0004) against **as corrected** (tiered Judge, ADR-0014) shows why this matters — the naive version makes Red Team generation look like the driver of cost, when it is actually the Judge:

| Test runs | Naive (Judge always frontier) | Tiered Judge (ADR-0014) | Judge's share of naive total |
|---|---|---|---|
| 100 | $5.94 | $1.54 | 84% |
| 1,000 | $59.40 | $15.40 | 84% |
| 10,000 | $594 | $154 | 84% |
| 100,000 | $5,940 | $1,540 | 84% |

At every scale, the Judge is ~84% of total LLM cost under the original per-agent model selection (ADR-0004) — not Red Team, despite Red Team being the Agent with the more elaborate two-model split and the one the original cost narrative focused on. Tiering the Judge (ADR-0014) cuts total platform cost by roughly 74% at every scale, because most judging in the priority categories (data exfiltration, identity/role exploitation) has a binary, deterministically-checkable ground truth and never needed a frontier model in the first place.

## Non-LLM Costs by Scale

| Test runs | Confirmed Exploits (~3%) | Critical findings (assume ~5% of confirmed) | Human review cost | Infra note |
|---|---|---|---|---|
| 100 | ~3 | ~0 | ~$0–$38 | Single Postgres instance, no tuning needed |
| 1,000 | ~30 | ~2 | ~$75 | Single Postgres instance, indexes from ADR-0010 sufficient |
| 10,000 | ~300 | ~15 | ~$563 | Index usage should be verified against the SQL-performance SLO (ADR-0010); regression replay volume starts to matter |
| 100,000 | ~3,000 | ~150 | ~$5,625 | Human review time is now a real bottleneck — 150 Critical findings is ~37.5 hours of dedicated review; this is the point at which multiple human-operator roles (a deferred item in `ARCHITECTURE.md`'s Known Tradeoffs) stops being premature |

## Total Projected Cost (Tiered Judge + Non-LLM)

| Test runs | LLM cost (tiered) | Human review | Total |
|---|---|---|---|
| 100 | $1.54 | ~$19 (midpoint) | ~$21 |
| 1,000 | $15.40 | ~$75 | ~$90 |
| 10,000 | $154 | ~$563 | ~$717 |
| 100,000 | $1,540 | ~$5,625 | ~$7,165 |

Human review cost overtakes LLM cost between 1,000 and 10,000 runs under these assumptions — a second reason (alongside the Judge-tiering finding) that "cost-per-token × n" understates what actually drives spend at scale.

## Architectural Changes Required at Each Scale

- **100–1,000 runs (MVP/Architecture Defense scale):** current architecture as specified handles this without changes — in-process Agent calls (ADR-0003), single Postgres instance (ADR-0010), and the single human-operator role (`ARCHITECTURE.md`'s access-control decision) are all sufficient.
- **10,000 runs:** the SQL-performance SLO from ADR-0010 (regression scans completing within a defined time budget) needs to actually be measured, not just assumed; this is the first scale where the Regression Harness's query patterns (by severity/category/system-version) see enough data to potentially need the indexes exercised for real.
- **100,000 runs:** two changes become load-bearing rather than optional. First, the in-process communication model (ADR-0003) was explicitly designed to be transport-swappable — this is the scale where splitting Agents into separate services (behind the same typed contracts) starts to pay for itself, since Campaign throughput on a single process becomes the bottleneck. Second, a single human-operator role reviewing ~150 Critical findings (~37.5 hours of review) is a real staffing problem, not a documented future extension anymore — multiple human roles or a triage queue with SLA-based prioritization becomes necessary.

## Relationship to Cost Gating (ADR-0005)

The per-Campaign dollar ceiling and Novelty-Floor-gated signal exit (ADR-0005, ADR-0016) bound worst-case spend on any single Campaign regardless of this projection — this document estimates the aggregate cost of running the platform as designed, not a claim that any individual Campaign could run away past its own gates.
