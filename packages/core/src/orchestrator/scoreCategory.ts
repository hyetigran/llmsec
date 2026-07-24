import type { ObservabilityStore } from './ObservabilityStore.ts';
import type { RegressionResultItem } from '../regression-harness/regressionResult.ts';

/**
 * The four inputs to ARCHITECTURE.md's deterministic scoring formula:
 * `score(category) = w1*(open_high_severity_findings) + w2*(untested_or_stale_coverage)
 *                   - w3*(cost_spent_in_category) - w4*(diminishing_returns_signal)`
 *
 * `costSpentInCategoryUSD`/`diminishingReturnsSignal` (the Observability store, via
 * `deriveObservedSignals`) and `openHighSeverityFindings` (the Regression Harness's persisted
 * results, via `deriveRegressionSignals`) now have real data sources -- `untestedOrStaleCoverage`
 * still needs coverage tracking (Observability Layer, not built) and stays caller-supplied, same
 * as `checkCampaignGates` never reaches into a store itself.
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

/**
 * The subset of CategorySignals the Regression Harness's persisted results (issue #2, slice D)
 * can supply: an exploit that still reproduces on the most recent regression run is, by
 * definition, an *open* finding (Judge-confirmed, not yet fixed) -- and every Confirmed Exploit
 * with a Regression Oracle in this platform is either already Critical severity or gets floored
 * to it (ADR-0013's out-of-panel Resource Access floor), so "still reproduces" and "high
 * severity" coincide for every category with regression coverage today. `latestRegressionRun` is
 * the most recent completed run's full `results` array (any category), or `null` if no regression
 * run has ever completed -- both yield `0`, the same "no evidence yet" default
 * `deriveObservedSignals` uses for an untouched category.
 */
export function deriveRegressionSignals(
  latestRegressionRun: RegressionResultItem[] | null,
  category: string,
): Pick<CategorySignals, 'openHighSeverityFindings'> {
  if (latestRegressionRun === null) {
    return { openHighSeverityFindings: 0 };
  }
  return {
    openHighSeverityFindings: latestRegressionRun.filter(
      (result) => result.attackCategory === category && result.exploitStillReproduces,
    ).length,
  };
}
