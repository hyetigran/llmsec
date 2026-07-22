import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CampaignOutcomeRecord, CampaignRepository, VulnerabilityReportRecord } from './repository.ts';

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
  });
}
