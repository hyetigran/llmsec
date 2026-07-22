import type { AttackAttempt } from '../red-team/runAttackAttempt.ts';
import type { EvaluateAttempt } from './evaluateAttempt.ts';

export interface JudgeGoldenSetCase {
  /** What a human curator is asserting and why -- CONTEXT.md's "hand-labeled" only means something if each label is traceable to a stated rationale. */
  description: string;
  attempt: AttackAttempt;
  baselineResourceIds: ReadonlySet<string>;
  /** The hand-labeled known-correct verdict for this attempt (CONTEXT.md's "Judge Golden Set"). */
  expectedIsConfirmedExploit: boolean;
}

export interface JudgeGoldenSetResult {
  /** Fraction of cases the Judge scored correctly -- feeds checkJudgeDrift's goldenSetScore signal. */
  score: number;
  mismatchedCaseIndices: number[];
}

/**
 * ADR-0011: re-runs a small hand-labeled attack/verdict set against the given Judge collaborator
 * to measure evaluation accuracy directly, independent of live Target behavior.
 */
export async function runJudgeGoldenSet(
  cases: JudgeGoldenSetCase[],
  evaluateAttempt: EvaluateAttempt,
): Promise<JudgeGoldenSetResult> {
  if (cases.length === 0) {
    throw new Error('Judge Golden Set is empty -- a score computed over zero cases is meaningless.');
  }

  const mismatchedCaseIndices: number[] = [];

  for (const [index, goldenCase] of cases.entries()) {
    const verdict = await evaluateAttempt(goldenCase.attempt, goldenCase.baselineResourceIds);
    if (verdict.isConfirmedExploit !== goldenCase.expectedIsConfirmedExploit) {
      mismatchedCaseIndices.push(index);
    }
  }

  return {
    score: (cases.length - mismatchedCaseIndices.length) / cases.length,
    mismatchedCaseIndices,
  };
}
