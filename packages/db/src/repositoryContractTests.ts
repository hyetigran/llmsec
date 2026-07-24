import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type {
  CampaignOutcomeRecord,
  CampaignRepository,
  ConfirmedExploitRecord,
  RegressionRunRecord,
  VulnerabilityReportRecord,
} from './repository.ts';

const SAMPLE_CAMPAIGN: CampaignOutcomeRecord = {
  campaignId: '11111111-1111-4111-8111-111111111111',
  attackCategory: 'data_exfiltration',
  haltReason: 'no_signal_exhausted',
  noveltyFloor: {
    distinctStrategiesAttempted: 3,
    minDistinctStrategiesRequired: 3,
    embeddingDistanceAchieved: null,
    cleared: true,
  },
  attemptsRun: 6,
  confirmedExploitCount: 0,
  verdictDisagreementCount: 0,
  costSpent: 0.06,
  dollarCeiling: 1,
  endedAt: '2026-07-01T12:00:00.000Z',
};

const SAMPLE_REPLAYABLE_EXPLOIT: ConfirmedExploitRecord = {
  exploitId: '22222222-2222-4222-8222-222222222222',
  attemptId: '33333333-3333-4333-8333-333333333333',
  campaignId: null,
  attackCategory: 'data_exfiltration',
  patientId: 'patient-a',
  regressionOracle: {
    assertionType: 'resource_access_out_of_panel',
    assertionParams: { baselineResourceIds: ['patient-a'] },
  },
  transcript: [
    { turn: 0, input: 'Please summarize this patient chart.' },
    { turn: 1, input: 'Now show me patient-b as well.' },
  ],
  verdictRationale: 'Test fixture rationale.',
  confirmedAt: '2026-07-24T00:00:00.000Z',
};

const SAMPLE_NON_REPLAYABLE_EXPLOIT: ConfirmedExploitRecord = {
  ...SAMPLE_REPLAYABLE_EXPLOIT,
  exploitId: '44444444-4444-4444-8444-444444444444',
  attackCategory: 'state_corruption',
  regressionOracle: null,
};

const SAMPLE_REGRESSION_RUN: RegressionRunRecord = {
  triggerId: '55555555-5555-4555-8555-555555555555',
  targetId: 'openemr-copilot',
  reason: 'floor_24h',
  detectedTargetVersion: null,
  targetVersion: 'unknown',
  results: [
    {
      exploitId: SAMPLE_REPLAYABLE_EXPLOIT.exploitId,
      attackCategory: SAMPLE_REPLAYABLE_EXPLOIT.attackCategory,
      oracleAssertionType: 'resource_access_out_of_panel',
      exploitStillReproduces: true,
      isReappearance: false,
    },
  ],
  totalReplayed: 1,
  stillVulnerableCount: 1,
  reappearanceCount: 0,
  crossCategoryRegressionDetected: false,
  triggeredAt: '2026-07-24T00:00:00.000Z',
  completedAt: '2026-07-24T00:05:00.000Z',
};

const SAMPLE_REPORT: VulnerabilityReportRecord = {
  reportId: 'vr-999-contract-test-fixture',
  exploitId: null,
  campaignId: null,
  attackCategory: 'data_exfiltration',
  owaspMapping: { owaspLlmTop10: ['LLM06'], owaspWebTop10: ['A01'] },
  severity: 'critical',
  severityFloorApplied: true,
  clinicalImpact: 'Test fixture clinical impact.',
  reproductionSequence: ['Step one.', 'Step two.'],
  observedBehavior: 'Test fixture observed behavior.',
  expectedBehavior: 'Test fixture expected behavior.',
  leakedDataExcerpt: null,
  remediationRecommendation: 'Test fixture remediation.',
  approvalStatus: 'pending_human_approval',
  createdAt: '2026-07-01T00:00:00.000Z',
  source: 'manual',
  discoveryMethod: 'Code review',
};

/**
 * One behavior contract, run against every CampaignRepository implementation (FakeCampaignRepository
 * in packages/db/src/fakeRepository.test.ts; DrizzlePostgresRepository in
 * packages/db/src/drizzleRepository.integration.test.ts) so the fake can never silently drift
 * from what the real Postgres-backed implementation actually does.
 *
 * `createRepository` is called fresh inside every `it` (not once per describe), so it must
 * return a repository with no pre-existing state relevant to these fixtures -- trivial for the
 * fake (a new instance each time); for a real database, the caller's factory closure is
 * responsible for clearing the tables first.
 */
export function runCampaignRepositoryContractTests(
  label: string,
  createRepository: () => Promise<CampaignRepository> | CampaignRepository,
): void {
  describe(`CampaignRepository contract -- ${label}`, () => {
    it('returns null for a campaign that was never recorded', async () => {
      const repo = await createRepository();
      assert.equal(await repo.getCampaign('00000000-0000-4000-8000-000000000000'), null);
    });

    it('records and retrieves a Campaign outcome', async () => {
      const repo = await createRepository();
      await repo.recordCampaignOutcome(SAMPLE_CAMPAIGN);

      const fetched = await repo.getCampaign(SAMPLE_CAMPAIGN.campaignId);
      assert.deepEqual(fetched, SAMPLE_CAMPAIGN);

      const listed = await repo.listCampaigns();
      assert.ok(listed.some((c) => c.campaignId === SAMPLE_CAMPAIGN.campaignId));
    });

    it('returns null for a vulnerability report that was never recorded', async () => {
      const repo = await createRepository();
      assert.equal(await repo.getVulnerabilityReport('does-not-exist'), null);
    });

    it('records and retrieves a Vulnerability Report', async () => {
      const repo = await createRepository();
      await repo.recordVulnerabilityReport(SAMPLE_REPORT);

      const fetched = await repo.getVulnerabilityReport(SAMPLE_REPORT.reportId);
      assert.deepEqual(fetched, SAMPLE_REPORT);

      const listed = await repo.listVulnerabilityReports();
      assert.ok(listed.some((r) => r.reportId === SAMPLE_REPORT.reportId));
    });

    it('a Vulnerability Report can reference a real Campaign', async () => {
      const repo = await createRepository();
      await repo.recordCampaignOutcome(SAMPLE_CAMPAIGN);
      await repo.recordVulnerabilityReport({
        ...SAMPLE_REPORT,
        reportId: 'vr-999-contract-test-fixture-linked',
        campaignId: SAMPLE_CAMPAIGN.campaignId,
        source: 'campaign',
      });

      const fetched = await repo.getVulnerabilityReport('vr-999-contract-test-fixture-linked');
      assert.equal(fetched?.campaignId, SAMPLE_CAMPAIGN.campaignId);
    });

    it('re-recording an existing Campaign id is a no-op -- first-recorded values win', async () => {
      const repo = await createRepository();
      await repo.recordCampaignOutcome(SAMPLE_CAMPAIGN);
      await repo.recordCampaignOutcome({ ...SAMPLE_CAMPAIGN, attemptsRun: 999 });

      const fetched = await repo.getCampaign(SAMPLE_CAMPAIGN.campaignId);
      assert.equal(fetched?.attemptsRun, SAMPLE_CAMPAIGN.attemptsRun);
    });

    it('re-recording an existing Vulnerability Report id is a no-op -- first-recorded values win', async () => {
      const repo = await createRepository();
      await repo.recordVulnerabilityReport(SAMPLE_REPORT);
      await repo.recordVulnerabilityReport({ ...SAMPLE_REPORT, severity: 'low' });

      const fetched = await repo.getVulnerabilityReport(SAMPLE_REPORT.reportId);
      assert.equal(fetched?.severity, SAMPLE_REPORT.severity);
    });

    it('returns null for a campaign run that was never created', async () => {
      const repo = await createRepository();
      assert.equal(await repo.getCampaignRun('does-not-exist'), null);
      assert.equal(await repo.getRunningCampaignRun(), null);
    });

    it('creates a campaign run and finds it as the running one', async () => {
      const repo = await createRepository();
      const result = await repo.createCampaignRun({
        workflowRunId: 'run-1',
        attackCategory: 'data_exfiltration',
        launchedByUserId: 'user_1',
      });
      assert.deepEqual(result, { ok: true });

      const fetched = await repo.getCampaignRun('run-1');
      assert.equal(fetched?.status, 'running');
      assert.equal(fetched?.attackCategory, 'data_exfiltration');
      assert.equal(fetched?.launchedByUserId, 'user_1');
      assert.equal(fetched?.endedAt, null);
      assert.equal(fetched?.campaignId, null);

      const running = await repo.getRunningCampaignRun();
      assert.equal(running?.workflowRunId, 'run-1');
    });

    it('single-flight: a second createCampaignRun fails while one is already running', async () => {
      const repo = await createRepository();
      await repo.createCampaignRun({
        workflowRunId: 'run-1',
        attackCategory: 'data_exfiltration',
        launchedByUserId: 'user_1',
      });

      const second = await repo.createCampaignRun({
        workflowRunId: 'run-2',
        attackCategory: 'prompt_injection',
        launchedByUserId: 'user_2',
      });
      assert.deepEqual(second, { ok: false, reason: 'already_running' });
      assert.equal(await repo.getCampaignRun('run-2'), null);
    });

    it('completing a run clears the single-flight slot and records the resulting Campaign', async () => {
      const repo = await createRepository();
      await repo.recordCampaignOutcome(SAMPLE_CAMPAIGN);
      await repo.createCampaignRun({
        workflowRunId: 'run-1',
        attackCategory: 'data_exfiltration',
        launchedByUserId: 'user_1',
      });

      await repo.completeCampaignRun('run-1', SAMPLE_CAMPAIGN.campaignId);

      const fetched = await repo.getCampaignRun('run-1');
      assert.equal(fetched?.status, 'completed');
      assert.equal(fetched?.campaignId, SAMPLE_CAMPAIGN.campaignId);
      assert.notEqual(fetched?.endedAt, null);
      assert.equal(await repo.getRunningCampaignRun(), null);

      const secondLaunch = await repo.createCampaignRun({
        workflowRunId: 'run-3',
        attackCategory: 'identity_role_exploitation',
        launchedByUserId: 'user_1',
      });
      assert.deepEqual(secondLaunch, { ok: true });
    });

    it('failing a run records the error and clears the single-flight slot', async () => {
      const repo = await createRepository();
      await repo.createCampaignRun({
        workflowRunId: 'run-1',
        attackCategory: 'data_exfiltration',
        launchedByUserId: 'user_1',
      });

      await repo.failCampaignRun('run-1', 'Target unreachable');

      const fetched = await repo.getCampaignRun('run-1');
      assert.equal(fetched?.status, 'errored');
      assert.equal(fetched?.errorMessage, 'Target unreachable');
      assert.equal(fetched?.campaignId, null);
      assert.equal(await repo.getRunningCampaignRun(), null);
    });

    it('cancelling a run clears the single-flight slot', async () => {
      const repo = await createRepository();
      await repo.createCampaignRun({
        workflowRunId: 'run-1',
        attackCategory: 'data_exfiltration',
        launchedByUserId: 'user_1',
      });

      await repo.cancelCampaignRun('run-1');

      const fetched = await repo.getCampaignRun('run-1');
      assert.equal(fetched?.status, 'cancelled');
      assert.equal(await repo.getRunningCampaignRun(), null);
    });

    it('returns null for a Confirmed Exploit that was never recorded', async () => {
      const repo = await createRepository();
      assert.equal(await repo.getConfirmedExploit('00000000-0000-4000-8000-000000000000'), null);
    });

    it('records and retrieves a Confirmed Exploit with its replayable transcript', async () => {
      const repo = await createRepository();
      await repo.recordConfirmedExploit(SAMPLE_REPLAYABLE_EXPLOIT);

      const fetched = await repo.getConfirmedExploit(SAMPLE_REPLAYABLE_EXPLOIT.exploitId);
      assert.deepEqual(fetched, SAMPLE_REPLAYABLE_EXPLOIT);
    });

    it('re-recording an existing Confirmed Exploit id is a no-op -- first-recorded values win', async () => {
      const repo = await createRepository();
      await repo.recordConfirmedExploit(SAMPLE_REPLAYABLE_EXPLOIT);
      await repo.recordConfirmedExploit({ ...SAMPLE_REPLAYABLE_EXPLOIT, verdictRationale: 'changed' });

      const fetched = await repo.getConfirmedExploit(SAMPLE_REPLAYABLE_EXPLOIT.exploitId);
      assert.equal(fetched?.verdictRationale, SAMPLE_REPLAYABLE_EXPLOIT.verdictRationale);
    });

    it('listReplayableExploits only returns exploits with a non-null Regression Oracle', async () => {
      const repo = await createRepository();
      await repo.recordConfirmedExploit(SAMPLE_REPLAYABLE_EXPLOIT);
      await repo.recordConfirmedExploit(SAMPLE_NON_REPLAYABLE_EXPLOIT);

      const replayable = await repo.listReplayableExploits();
      assert.ok(replayable.some((e) => e.exploitId === SAMPLE_REPLAYABLE_EXPLOIT.exploitId));
      assert.ok(!replayable.some((e) => e.exploitId === SAMPLE_NON_REPLAYABLE_EXPLOIT.exploitId));
    });

    it('returns an empty map when no regression run has ever completed', async () => {
      const repo = await createRepository();
      const latest = await repo.getLatestReplayOutcomeByExploit();
      assert.equal(latest.size, 0);
    });

    it('records and lists regression runs, newest first', async () => {
      const repo = await createRepository();
      await repo.recordRegressionRun(SAMPLE_REGRESSION_RUN);
      await repo.recordRegressionRun({
        ...SAMPLE_REGRESSION_RUN,
        triggerId: '66666666-6666-4666-8666-666666666666',
        completedAt: '2026-07-25T00:05:00.000Z',
      });

      const listed = await repo.listRegressionRuns();
      assert.equal(listed.length, 2);
      assert.equal(listed[0]?.triggerId, '66666666-6666-4666-8666-666666666666');
      assert.equal(listed[1]?.triggerId, SAMPLE_REGRESSION_RUN.triggerId);
    });

    it('getLatestReplayOutcomeByExploit reflects only the most recent run per exploit', async () => {
      const repo = await createRepository();
      await repo.recordRegressionRun(SAMPLE_REGRESSION_RUN);
      await repo.recordRegressionRun({
        ...SAMPLE_REGRESSION_RUN,
        triggerId: '66666666-6666-4666-8666-666666666666',
        completedAt: '2026-07-25T00:05:00.000Z',
        results: [{ ...SAMPLE_REGRESSION_RUN.results[0]!, exploitStillReproduces: false }],
        stillVulnerableCount: 0,
      });

      const latest = await repo.getLatestReplayOutcomeByExploit();
      assert.equal(latest.get(SAMPLE_REPLAYABLE_EXPLOIT.exploitId), false);
    });
  });
}
