import type { ObservabilityStore } from './ObservabilityStore.ts';

/**
 * The four inputs to ARCHITECTURE.md's deterministic scoring formula:
 * `score(category) = w1*(open_high_severity_findings) + w2*(untested_or_stale_coverage)
 *                   - w3*(cost_spent_in_category) - w4*(diminishing_returns_signal)`
 *
 * Only `costSpentInCategoryUSD` and `diminishingReturnsSignal` have a real data source today
 * (the Observability store, via `deriveObservedSignals`) -- `openHighSeverityFindings` needs
 * persisted Vulnerability Reports (Documentation Agent, not built) and `untestedOrStaleCoverage`
 * needs coverage tracking (Observability Layer, not built). Both stay caller-supplied until
 * those exist, same as `checkCampaignGates` never reaches into a store itself.
 */
export interface CategorySignals {
  openHighSeverityFindings: number;
  untestedOrStaleCoverage: number;
  costSpentInCategoryUSD: number;
  diminishingReturnsSignal: number;
}

export interface ScoringWeights {
  w1: number;
  w2: number;
  w3: number;
  w4: number;
}

/** ARCHITECTURE.md's Orchestrator scoring formula -- the deterministic half only; the LLM
 * tie-break/novel-combination step that runs once per Campaign over the shortlist is separate,
 * not-yet-built scope (no Orchestrator-specific model/provider has been decided). */
export function scoreCategory(signals: CategorySignals, weights: ScoringWeights): number {
  return (
    weights.w1 * signals.openHighSeverityFindings +
    weights.w2 * signals.untestedOrStaleCoverage -
    weights.w3 * signals.costSpentInCategoryUSD -
    weights.w4 * signals.diminishingReturnsSignal
  );
}

export interface CategoryScoreInput {
  category: string;
  signals: CategorySignals;
}

export interface RankedCategory {
  category: string;
  score: number;
}

/** Scores and sorts highest-first ("highest-scoring categories are shortlisted", ARCHITECTURE.md). Stable on ties. */
export function rankCategories(entries: CategoryScoreInput[], weights: ScoringWeights): RankedCategory[] {
  return entries
    .map((entry) => ({ category: entry.category, score: scoreCategory(entry.signals, weights) }))
    .sort((a, b) => b.score - a.score);
}

/** The subset of CategorySignals the Observability store (item 5) can actually supply today. */
export function deriveObservedSignals(
  store: ObservabilityStore,
  category: string,
): Pick<CategorySignals, 'costSpentInCategoryUSD' | 'diminishingReturnsSignal'> {
  const observed = store.getObservedState(category);
  return {
    costSpentInCategoryUSD: observed.costSpentUSD,
    diminishingReturnsSignal: observed.consecutiveAttemptsWithoutConfirmedExploitOrDisagreement,
  };
}
