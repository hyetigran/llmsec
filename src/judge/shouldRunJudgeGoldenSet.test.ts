import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { shouldRunJudgeGoldenSet, type GoldenSetScheduleConfig } from './shouldRunJudgeGoldenSet.ts';

const config: GoldenSetScheduleConfig = {
  runEveryNCampaigns: 10,
  runEveryNCampaignsWhenPriorityRaised: 2,
};

describe('shouldRunJudgeGoldenSet', () => {
  it('does not run before the normal N-Campaign cadence is reached', () => {
    const result = shouldRunJudgeGoldenSet({ campaignsSinceLastGoldenSetRun: 9, recommendGoldenSetSoon: false }, config);
    assert.equal(result, false);
  });

  it('ADR-0011: runs every N Campaigns at the normal cadence', () => {
    const result = shouldRunJudgeGoldenSet({ campaignsSinceLastGoldenSetRun: 10, recommendGoldenSetSoon: false }, config);
    assert.equal(result, true);
  });

  it('runs past the normal cadence too, not just exactly on the boundary', () => {
    const result = shouldRunJudgeGoldenSet({ campaignsSinceLastGoldenSetRun: 15, recommendGoldenSetSoon: false }, config);
    assert.equal(result, true);
  });

  it('ADR-0011: a raised priority (checkJudgeDrift.recommendGoldenSetSoon) runs it sooner, on the shorter cadence', () => {
    const notYet = shouldRunJudgeGoldenSet({ campaignsSinceLastGoldenSetRun: 1, recommendGoldenSetSoon: true }, config);
    assert.equal(notYet, false);

    const dueSoon = shouldRunJudgeGoldenSet({ campaignsSinceLastGoldenSetRun: 2, recommendGoldenSetSoon: true }, config);
    assert.equal(dueSoon, true);
  });

  it('a raised priority does not delay a run that was already due on the normal cadence', () => {
    const result = shouldRunJudgeGoldenSet({ campaignsSinceLastGoldenSetRun: 10, recommendGoldenSetSoon: true }, config);
    assert.equal(result, true);
  });

  it('throws for a misconfigured schedule where the raised-priority cadence is not actually shorter', () => {
    assert.throws(
      () => shouldRunJudgeGoldenSet(
        { campaignsSinceLastGoldenSetRun: 5, recommendGoldenSetSoon: true },
        { runEveryNCampaigns: 10, runEveryNCampaignsWhenPriorityRaised: 10 },
      ),
      /shorter/,
    );
  });
});
