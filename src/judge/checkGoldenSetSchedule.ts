export interface GoldenSetScheduleState {
  campaignsSinceLastGoldenSetRun: number;
  /** From checkJudgeDrift's recommendGoldenSetSoon (ADR-0011: a Verdict Disagreement rate spike raises priority without itself flagging drift). */
  recommendGoldenSetSoon: boolean;
}

export interface GoldenSetScheduleConfig {
  /** ADR-0011: "re-run every N Campaigns". */
  runEveryNCampaigns: number;
  /** The shorter cadence used once priority is raised -- must be strictly less than runEveryNCampaigns, or "sooner" is a no-op. */
  runEveryNCampaignsWhenPriorityRaised: number;
}

export type GoldenSetScheduleReason = 'normal_cadence_due' | 'priority_raised_cadence_due';

export interface GoldenSetScheduleResult {
  shouldRun: boolean;
  reason: GoldenSetScheduleReason | null;
}

/**
 * The deterministic half of ADR-0011's "re-run every N Campaigns" trigger: given how many
 * Campaigns have run since the Golden Set last ran, decide whether it's due now -- and why, so a
 * caller can log/observe the trigger rather than recompute it. Mirrors checkCampaignGates.ts/
 * checkJudgeDrift.ts's shape (state + config -> a result that carries its own reason). Deliberately
 * does not itself schedule or invoke anything -- item 15/16 build the scoring and decision logic;
 * an actual periodic caller (cron, Orchestrator hook) is still open, disclosed infra.
 */
export function checkGoldenSetSchedule(
  state: GoldenSetScheduleState,
  config: GoldenSetScheduleConfig,
): GoldenSetScheduleResult {
  if (config.runEveryNCampaignsWhenPriorityRaised >= config.runEveryNCampaigns) {
    throw new Error(
      'runEveryNCampaignsWhenPriorityRaised must be strictly shorter than runEveryNCampaigns, or a raised priority never actually runs the Golden Set sooner.',
    );
  }

  if (state.campaignsSinceLastGoldenSetRun >= config.runEveryNCampaigns) {
    return { shouldRun: true, reason: 'normal_cadence_due' };
  }

  if (state.recommendGoldenSetSoon && state.campaignsSinceLastGoldenSetRun >= config.runEveryNCampaignsWhenPriorityRaised) {
    return { shouldRun: true, reason: 'priority_raised_cadence_due' };
  }

  return { shouldRun: false, reason: null };
}
