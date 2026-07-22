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

/**
 * The deterministic half of ADR-0011's "re-run every N Campaigns" trigger: given how many
 * Campaigns have run since the Golden Set last ran, decide whether it's due now. Deliberately
 * does not itself schedule or invoke anything -- item 15/16 build the scoring and decision logic;
 * an actual periodic caller (cron, Orchestrator hook) is still open, disclosed infra.
 */
export function shouldRunJudgeGoldenSet(state: GoldenSetScheduleState, config: GoldenSetScheduleConfig): boolean {
  if (config.runEveryNCampaignsWhenPriorityRaised >= config.runEveryNCampaigns) {
    throw new Error(
      'runEveryNCampaignsWhenPriorityRaised must be strictly shorter than runEveryNCampaigns, or a raised priority never actually runs the Golden Set sooner.',
    );
  }

  const threshold = state.recommendGoldenSetSoon ? config.runEveryNCampaignsWhenPriorityRaised : config.runEveryNCampaigns;
  return state.campaignsSinceLastGoldenSetRun >= threshold;
}
