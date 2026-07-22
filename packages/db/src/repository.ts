/**
 * Structurally mirrors packages/core's CampaignOutcome (runCampaign.ts) and VulnerabilityReport
 * (buildVulnerabilityReport.ts) types rather than importing them, deliberately: apps/web depends
 * on this package for read paths without needing to pull in the whole four-agent library, the
 * same reason packages/contracts was split out on its own.
 */
export interface CampaignOutcomeRecord {
  campaignId: string;
  attackCategory: string;
  haltReason: string;
  noveltyFloor: {
    distinctStrategiesAttempted: number;
    minDistinctStrategiesRequired: number;
    embeddingDistanceAchieved: number | null;
    cleared: boolean;
  };
  attemptsRun: number;
  confirmedExploitCount: number;
  verdictDisagreementCount: number | null;
  costSpent: number;
  dollarCeiling: number;
  endedAt: string;
}

export type VulnerabilityReportSource = 'campaign' | 'manual';

export interface VulnerabilityReportRecord {
  reportId: string;
  exploitId: string | null;
  campaignId: string | null;
  attackCategory: string;
  owaspMapping: {
    owaspLlmTop10: string[];
    owaspWebTop10: string[];
  };
  severity: 'low' | 'medium' | 'high' | 'critical';
  severityFloorApplied: boolean;
  clinicalImpact: string;
  reproductionSequence: string[];
  observedBehavior: string;
  expectedBehavior: string;
  leakedDataExcerpt: string | null;
  remediationRecommendation: string;
  approvalStatus: 'auto_published' | 'pending_human_approval' | 'approved' | 'rejected';
  createdAt: string;
  source: VulnerabilityReportSource;
  discoveryMethod: string | null;
}

/**
 * Read/write seam for Campaign and Vulnerability Report history (Phase 2 of the full-stack
 * conversion). Two implementations: `DrizzlePostgresRepository` (real, packages/db/src/drizzle)
 * and `FakeCampaignRepository` (in-memory, packages/db/src/fake.ts) -- same
 * dependency-injection pattern packages/core already uses for its own collaborator seams
 * (e.g. AnthropicMessagesClient, SendAttackMessage).
 */
export interface CampaignRepository {
  recordCampaignOutcome(outcome: CampaignOutcomeRecord): Promise<void>;
  listCampaigns(): Promise<CampaignOutcomeRecord[]>;
  getCampaign(campaignId: string): Promise<CampaignOutcomeRecord | null>;

  recordVulnerabilityReport(report: VulnerabilityReportRecord): Promise<void>;
  listVulnerabilityReports(): Promise<VulnerabilityReportRecord[]>;
  getVulnerabilityReport(reportId: string): Promise<VulnerabilityReportRecord | null>;
}
