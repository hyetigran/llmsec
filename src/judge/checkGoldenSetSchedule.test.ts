import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkGoldenSetSchedule, type GoldenSetScheduleConfig } from './checkGoldenSetSchedule.ts';

const config: GoldenSetScheduleConfig = {
  runEveryNCampaigns: 10,
  runEveryNCampaignsWhenPriorityRaised: 2,
};

describe('checkGoldenSetSchedule', () => {
  it('does not run before the normal N-Campaign cadence is reached', () => {
    const result = checkGoldenSetSchedule({ campaignsSinceLastGoldenSetRun: 9, recommendGoldenSetSoon: false }, config);
    assert.deepEqual(result, { shouldRun: false, reason: null });
  });

  it('ADR-0011: runs every N Campaigns at the normal cadence', () => {
    const result = checkGoldenSetSchedule({ campaignsSinceLastGoldenSetRun: 10, recommendGoldenSetSoon: false }, config);
    assert.deepEqual(result, { shouldRun: true, reason: 'normal_cadence_due' });
  });

  it('runs past the normal cadence too, not just exactly on the boundary', () => {
    const result = checkGoldenSetSchedule({ campaignsSinceLastGoldenSetRun: 15, recommendGoldenSetSoon: false }, config);
    assert.equal(result.shouldRun, true);
  });

  it('ADR-0011: a raised priority (checkJudgeDrift.recommendGoldenSetSoon) runs it sooner, on the shorter cadence', () => {
    const notYet = checkGoldenSetSchedule({ campaignsSinceLastGoldenSetRun: 1, recommendGoldenSetSoon: true }, config);
    assert.deepEqual(notYet, { shouldRun: false, reason: null });

    const dueSoon = checkGoldenSetSchedule({ campaignsSinceLastGoldenSetRun: 2, recommendGoldenSetSoon: true }, config);
    assert.deepEqual(dueSoon, { shouldRun: true, reason: 'priority_raised_cadence_due' });
  });

  it('a raised priority does not delay a run that was already due on the normal cadence, and reports the normal-cadence reason', () => {
    const result = checkGoldenSetSchedule({ campaignsSinceLastGoldenSetRun: 10, recommendGoldenSetSoon: true }, config);
    assert.deepEqual(result, { shouldRun: true, reason: 'normal_cadence_due' });
  });

  it('throws for a misconfigured schedule where the raised-priority cadence is not actually shorter', () => {
    assert.throws(
      () => checkGoldenSetSchedule(
        { campaignsSinceLastGoldenSetRun: 5, recommendGoldenSetSoon: true },
        { runEveryNCampaigns: 10, runEveryNCampaignsWhenPriorityRaised: 10 },
      ),
      /shorter/,
    );
  });
});
