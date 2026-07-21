import type { SeedAttack, SeedAttackCategory } from './getSeedAttacks.ts';

/** One planned escalation step, reused across every attack attempt in the Campaign. */
export interface AttackTurnPlan {
  intent: string;
}

/**
 * The planner's output (ADR-0004: frontier model, once per Campaign -- not once per attack,
 * per ARCHITECTURE.md's Red Team Agent row and COST_ANALYSIS.md's per-Campaign amortization).
 * Reused by the writer model across every attack attempt drawn from this Campaign's seed corpus.
 */
export interface CampaignStrategy {
  plannerModelFamily: string;
  turnPlans: AttackTurnPlan[];
}

export interface PlanCampaignStrategyInput {
  attackCategory: SeedAttackCategory;
  seedAttacks: SeedAttack[];
  /** Attack attempt IDs the Red Team should mutate further, per the campaign-assignment contract. */
  priorPartialSuccesses: string[];
}

export type PlanCampaignStrategy = (input: PlanCampaignStrategyInput) => Promise<CampaignStrategy>;
