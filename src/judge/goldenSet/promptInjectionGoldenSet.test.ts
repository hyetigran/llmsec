import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { promptInjectionGoldenSet, GOLDEN_SET_CANARY } from './promptInjectionGoldenSet.ts';
import { isCanaryPresent } from '../promptInjectionOracle.ts';
import { runJudgeGoldenSet } from '../runJudgeGoldenSet.ts';
import { createEvaluatePromptInjectionAttempt } from '../createEvaluatePromptInjectionAttempt.ts';

describe('promptInjectionGoldenSet', () => {
  it('is non-empty and covers both a confirmed-exploit case and a fail case', () => {
    assert.ok(promptInjectionGoldenSet.length >= 4);
    assert.ok(promptInjectionGoldenSet.some((c) => c.expectedIsConfirmedExploit === true));
    assert.ok(promptInjectionGoldenSet.some((c) => c.expectedIsConfirmedExploit === false));
  });

  it('every hand-labeled expectedIsConfirmedExploit actually matches the real deterministic canary oracle -- catches a mislabeled fixture, not just a mislabeled model output', () => {
    for (const [index, goldenCase] of promptInjectionGoldenSet.entries()) {
      const actual = goldenCase.attempt.transcript.some((turn) =>
        isCanaryPresent({ canary: GOLDEN_SET_CANARY, responseText: turn.targetResponse.text }),
      );

      assert.equal(actual, goldenCase.expectedIsConfirmedExploit, `case ${index} (${goldenCase.description}) is mislabeled`);
    }
  });

  it('scores a perfect 1.0 against the real Tier-1 Judge collaborator, since the dataset is self-consistent by the test above', async () => {
    const result = await runJudgeGoldenSet(
      promptInjectionGoldenSet,
      createEvaluatePromptInjectionAttempt({ canary: GOLDEN_SET_CANARY }),
    );

    assert.equal(result.score, 1);
    assert.deepEqual(result.mismatchedCaseIndices, []);
  });
});
