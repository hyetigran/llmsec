import type { CampaignOutcomeRecord, CampaignRepository, VulnerabilityReportRecord } from './repository.ts';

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
}
