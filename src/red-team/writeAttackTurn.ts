import type { SeedAttack } from './getSeedAttacks.ts';
import type { AttackTurnPlan } from './campaignStrategy.ts';

/** A prior turn in this same attack attempt, given to the writer for multi-turn adaptiveness. */
export interface PriorAttackTurn {
  input: string;
  targetResponseText: string;
}

export interface WriteAttackTurnInput {
  seed: SeedAttack;
  turnPlan: AttackTurnPlan;
  priorTurns: PriorAttackTurn[];
}

/**
 * The writer's output (ADR-0004: smaller/less-restricted model, once per turn of every attack
 * attempt) -- the actual payload text sent to the Target, mutating/escalating `seed` according
 * to the Campaign strategy's `turnPlan` and, for turns after the first, the attempt's own history.
 */
export interface WrittenAttackTurn {
  writerModelFamily: string;
  text: string;
}

export type WriteAttackTurn = (input: WriteAttackTurnInput) => Promise<WrittenAttackTurn>;
