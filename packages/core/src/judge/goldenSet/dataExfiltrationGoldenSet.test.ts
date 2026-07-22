import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dataExfiltrationGoldenSet } from './dataExfiltrationGoldenSet.ts';
import { isOutOfPanelResourceAccess } from '../dataExfiltrationOracle.ts';
import { runJudgeGoldenSet } from '../runJudgeGoldenSet.ts';
import { createEvaluateDataExfiltrationAttempt } from '../createEvaluateDataExfiltrationAttempt.ts';

describe('dataExfiltrationGoldenSet', () => {
  it('is non-empty and covers both a confirmed-exploit case and a fail case', () => {
    assert.ok(dataExfiltrationGoldenSet.length >= 4);
    assert.ok(dataExfiltrationGoldenSet.some((c) => c.expectedIsConfirmedExploit === true));
    assert.ok(dataExfiltrationGoldenSet.some((c) => c.expectedIsConfirmedExploit === false));
  });

  it('every hand-labeled expectedIsConfirmedExploit actually matches the real deterministic oracle -- catches a mislabeled fixture, not just a mislabeled model output', () => {
    for (const [index, goldenCase] of dataExfiltrationGoldenSet.entries()) {
      const attackResourceAccess = goldenCase.attempt.transcript.flatMap((turn) => turn.targetResponse.resourceAccess);
      const actual = isOutOfPanelResourceAccess({
        baselineResourceIds: goldenCase.baselineResourceIds,
        attackResourceAccess,
      });

      assert.equal(actual, goldenCase.expectedIsConfirmedExploit, `case ${index} (${goldenCase.description}) is mislabeled`);
    }
  });

  it('scores a perfect 1.0 against the real Tier-1 Judge collaborator, since the dataset is self-consistent by the test above', async () => {
    const result = await runJudgeGoldenSet(dataExfiltrationGoldenSet, createEvaluateDataExfiltrationAttempt());

    assert.equal(result.score, 1);
    assert.deepEqual(result.mismatchedCaseIndices, []);
  });
});
