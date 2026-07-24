import type {
  CampaignOutcomeRecord,
  CampaignRepository,
  CampaignRunRecord,
  ConfirmedExploitRecord,
  CreateCampaignRunInput,
  CreateCampaignRunResult,
  RegressionRunRecord,
  ReplayableExploitRecord,
  VulnerabilityReportRecord,
} from './repository.ts';

/**
 * In-memory CampaignRepository for tests -- never touches a real Postgres instance.
 *
 * Recording an id that's already present is a no-op, matching DrizzlePostgresRepository's
 * onConflictDoNothing (both a campaignId and a reportId are the domain's own stable identity,
 * assigned once at creation -- a second "record" call for the same id is a retry/re-seed, not a
 * real update, so the first-recorded values win on both implementations).
 */
export class FakeCampaignRepository implements CampaignRepository {
  private readonly campaigns = new Map<string, CampaignOutcomeRecord>();
  private readonly vulnerabilityReports = new Map<string, VulnerabilityReportRecord>();
  private readonly campaignRuns = new Map<string, CampaignRunRecord>();
  private readonly confirmedExploits = new Map<string, ConfirmedExploitRecord>();
  private readonly regressionRuns = new Map<string, RegressionRunRecord>();

  async recordCampaignOutcome(outcome: CampaignOutcomeRecord): Promise<void> {
    if (this.campaigns.has(outcome.campaignId)) {
      return;
    }
    this.campaigns.set(outcome.campaignId, outcome);
  }

  async listCampaigns(): Promise<CampaignOutcomeRecord[]> {
    return [...this.campaigns.values()];
  }

  async getCampaign(campaignId: string): Promise<CampaignOutcomeRecord | null> {
    return this.campaigns.get(campaignId) ?? null;
  }

  async recordVulnerabilityReport(report: VulnerabilityReportRecord): Promise<void> {
    if (this.vulnerabilityReports.has(report.reportId)) {
      return;
    }
    this.vulnerabilityReports.set(report.reportId, report);
  }

  async listVulnerabilityReports(): Promise<VulnerabilityReportRecord[]> {
    return [...this.vulnerabilityReports.values()];
  }

  async getVulnerabilityReport(reportId: string): Promise<VulnerabilityReportRecord | null> {
    return this.vulnerabilityReports.get(reportId) ?? null;
  }

  async createCampaignRun(input: CreateCampaignRunInput): Promise<CreateCampaignRunResult> {
    const alreadyRunning = [...this.campaignRuns.values()].some((run) => run.status === 'running');
    if (alreadyRunning) {
      return { ok: false, reason: 'already_running' };
    }
    this.campaignRuns.set(input.workflowRunId, {
      workflowRunId: input.workflowRunId,
      attackCategory: input.attackCategory,
      status: 'running',
      launchedByUserId: input.launchedByUserId,
      startedAt: new Date().toISOString(),
      endedAt: null,
      errorMessage: null,
      campaignId: null,
    });
    return { ok: true };
  }

  async getCampaignRun(workflowRunId: string): Promise<CampaignRunRecord | null> {
    return this.campaignRuns.get(workflowRunId) ?? null;
  }

  async getRunningCampaignRun(): Promise<CampaignRunRecord | null> {
    return [...this.campaignRuns.values()].find((run) => run.status === 'running') ?? null;
  }

  async completeCampaignRun(workflowRunId: string, campaignId: string): Promise<void> {
    this.transitionCampaignRun(workflowRunId, { status: 'completed', campaignId });
  }

  async failCampaignRun(workflowRunId: string, errorMessage: string): Promise<void> {
    this.transitionCampaignRun(workflowRunId, { status: 'errored', errorMessage });
  }

  async cancelCampaignRun(workflowRunId: string): Promise<void> {
    this.transitionCampaignRun(workflowRunId, { status: 'cancelled' });
  }

  private transitionCampaignRun(
    workflowRunId: string,
    changes: Partial<Pick<CampaignRunRecord, 'status' | 'campaignId' | 'errorMessage'>>,
  ): void {
    const existing = this.campaignRuns.get(workflowRunId);
    if (existing === undefined) {
      return;
    }
    this.campaignRuns.set(workflowRunId, {
      ...existing,
      ...changes,
      endedAt: new Date().toISOString(),
    });
  }

  async recordConfirmedExploit(exploit: ConfirmedExploitRecord): Promise<void> {
    if (this.confirmedExploits.has(exploit.exploitId)) {
      return;
    }
    this.confirmedExploits.set(exploit.exploitId, exploit);
  }

  async getConfirmedExploit(exploitId: string): Promise<ConfirmedExploitRecord | null> {
    return this.confirmedExploits.get(exploitId) ?? null;
  }

  async listReplayableExploits(): Promise<ReplayableExploitRecord[]> {
    return [...this.confirmedExploits.values()].filter(
      (exploit): exploit is ReplayableExploitRecord => exploit.regressionOracle !== null,
    );
  }

  async recordRegressionRun(run: RegressionRunRecord): Promise<void> {
    if (this.regressionRuns.has(run.triggerId)) {
      return;
    }
    this.regressionRuns.set(run.triggerId, run);
  }

  async listRegressionRuns(): Promise<RegressionRunRecord[]> {
    return [...this.regressionRuns.values()].sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  }

  async getLatestReplayOutcomeByExploit(): Promise<ReadonlyMap<string, boolean>> {
    const runsNewestFirst = await this.listRegressionRuns();
    const latest = new Map<string, boolean>();
    for (const run of runsNewestFirst) {
      for (const result of run.results) {
        if (!latest.has(result.exploitId)) {
          latest.set(result.exploitId, result.exploitStillReproduces);
        }
      }
    }
    return latest;
  }
}
