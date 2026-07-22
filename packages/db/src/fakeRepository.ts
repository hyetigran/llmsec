import type { CampaignOutcomeRecord, CampaignRepository, VulnerabilityReportRecord } from './repository.ts';

/** In-memory CampaignRepository for tests -- never touches a real Postgres instance. */
export class FakeCampaignRepository implements CampaignRepository {
  private readonly campaigns = new Map<string, CampaignOutcomeRecord>();
  private readonly vulnerabilityReports = new Map<string, VulnerabilityReportRecord>();

  async recordCampaignOutcome(outcome: CampaignOutcomeRecord): Promise<void> {
    this.campaigns.set(outcome.campaignId, outcome);
  }

  async listCampaigns(): Promise<CampaignOutcomeRecord[]> {
    return [...this.campaigns.values()];
  }

  async getCampaign(campaignId: string): Promise<CampaignOutcomeRecord | null> {
    return this.campaigns.get(campaignId) ?? null;
  }

  async recordVulnerabilityReport(report: VulnerabilityReportRecord): Promise<void> {
    this.vulnerabilityReports.set(report.reportId, report);
  }

  async listVulnerabilityReports(): Promise<VulnerabilityReportRecord[]> {
    return [...this.vulnerabilityReports.values()];
  }

  async getVulnerabilityReport(reportId: string): Promise<VulnerabilityReportRecord | null> {
    return this.vulnerabilityReports.get(reportId) ?? null;
  }
}
