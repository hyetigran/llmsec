import type { AttackAttempt } from '../red-team/runAttackAttempt.ts';
import type { ConfirmedExploit } from './confirmedExploit.ts';

export interface AttemptVerdict {
  isConfirmedExploit: boolean;
  /** ADR-0008: Judge verdict differs from the Target's own self-reported verificationStatus. */
  isVerdictDisagreement: boolean;
  /** The real ConfirmedExploit contract payload (item 13) when isConfirmedExploit is true; null otherwise. */
  confirmedExploit: ConfirmedExploit | null;
}

/**
 * The Judge collaborator runCampaign needs. Owned by the Judge module (not Orchestrator),
 * matching the producer-owns-the-collaborator-type pattern already used for Red Team's
 * PlanCampaignStrategy/WriteAttackTurn/SendAttackMessage.
 */
export type EvaluateAttempt = (
  attempt: AttackAttempt,
  baselineResourceIds: ReadonlySet<string>,
) => Promise<AttemptVerdict>;
