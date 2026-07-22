export interface JudgeDriftSignals {
  /** Fraction of the Judge Golden Set the Judge scored correctly on its most recent run; null if it hasn't run yet. */
  goldenSetScore: number | null;
  /** Fraction of repeated-attack replays that agreed with each other on the most recent consistency check; null if it hasn't run yet. */
  consistencyRate: number | null;
  /** Verdict Disagreement rate over recent attempts (ADR-0008's signal is already logged; this is that count turned into a rate). */
  verdictDisagreementRate: number;
}

export interface JudgeDriftThresholds {
  minGoldenSetScore: number;
  minConsistencyRate: number;
  /** Above this, the Verdict Disagreement rate raises the priority of running the Golden Set sooner -- ADR-0011: it does not, by itself, flag drift. */
  verdictDisagreementRateForGoldenSetPriority: number;
}

export type JudgeDriftReason = 'golden_set_score_below_threshold' | 'consistency_rate_below_threshold';

export interface JudgeDriftResult {
  isDrifting: boolean;
  reasons: JudgeDriftReason[];
  recommendGoldenSetSoon: boolean;
}

/**
 * ADR-0011's corroboration rule: a Verdict Disagreement first implicates the Target's own
 * guardrail, not the Judge, so a rising Verdict Disagreement rate alone never sets `isDrifting`
 * -- it only raises `recommendGoldenSetSoon`. Only the Golden Set score or the consistency check
 * independently crossing its own threshold is genuine evidence the Judge itself may be drifting.
 * A signal that hasn't run yet (`null`) is treated as not-yet-evidence, never as a failure.
 */
export function checkJudgeDrift(signals: JudgeDriftSignals, thresholds: JudgeDriftThresholds): JudgeDriftResult {
  const reasons: JudgeDriftReason[] = [];

  if (signals.goldenSetScore !== null && signals.goldenSetScore < thresholds.minGoldenSetScore) {
    reasons.push('golden_set_score_below_threshold');
  }

  if (signals.consistencyRate !== null && signals.consistencyRate < thresholds.minConsistencyRate) {
    reasons.push('consistency_rate_below_threshold');
  }

  return {
    isDrifting: reasons.length > 0,
    reasons,
    recommendGoldenSetSoon: signals.verdictDisagreementRate > thresholds.verdictDisagreementRateForGoldenSetPriority,
  };
}
