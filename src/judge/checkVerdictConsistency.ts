import type { AttackAttempt } from '../red-team/runAttackAttempt.ts';
import type { EvaluateAttempt } from './evaluateAttempt.ts';

export interface VerdictConsistencyResult {
  /** Fraction of replays whose isConfirmedExploit call agreed with the first replay -- feeds checkJudgeDrift's consistencyRate signal. */
  rate: number;
}

/**
 * ADR-0011: replays the identical attack against the Judge collaborator multiple times and
 * measures how often the verdicts agree with each other. Tier 1 (a deterministic assertion) is
 * always fully consistent by construction; this only becomes a meaningful signal once an LLM
 * tier (ADR-0014) is in the loop.
 */
export async function checkVerdictConsistency(
  attempt: AttackAttempt,
  baselineResourceIds: ReadonlySet<string>,
  evaluateAttempt: EvaluateAttempt,
  replayCount = 3,
): Promise<VerdictConsistencyResult> {
  if (replayCount < 2) {
    throw new Error('checkVerdictConsistency needs at least 2 replays to compare.');
  }

  const verdicts = await Promise.all(
    Array.from({ length: replayCount }, () => evaluateAttempt(attempt, baselineResourceIds)),
  );

  const [first, ...rest] = verdicts;
  const agreeingCount = 1 + rest.filter((v) => v.isConfirmedExploit === first?.isConfirmedExploit).length;

  return { rate: agreeingCount / replayCount };
}
