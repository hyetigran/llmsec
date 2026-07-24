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

export type CampaignRunStatus = 'running' | 'completed' | 'errored' | 'cancelled';

/**
 * One live-Campaign launch (Phase 4: the Vercel Workflow trigger). `workflowRunId` is the
 * Workflow SDK's own `Run.runId` -- this row's identity is the same as the real-world thing it
 * tracks, not a separately-generated id.
 */
export interface CampaignRunRecord {
  workflowRunId: string;
  attackCategory: string;
  status: CampaignRunStatus;
  launchedByUserId: string;
  startedAt: string;
  endedAt: string | null;
  errorMessage: string | null;
  campaignId: string | null;
}

export interface CreateCampaignRunInput {
  workflowRunId: string;
  attackCategory: string;
  launchedByUserId: string;
}

/** `'already_running'` is a normal, expected outcome (single-flight), not an exceptional one -- the launch API route turns it into a 409, not a 500. */
export type CreateCampaignRunResult = { ok: true } | { ok: false; reason: 'already_running' };

export type RegressionOracleAssertionType = 'resource_access_out_of_panel' | 'response_contains_canary' | 'custom';

export interface RegressionOracleRecord {
  assertionType: RegressionOracleAssertionType;
  assertionParams: Record<string, unknown>;
}

export interface ReplayTranscriptTurnRecord {
  turn: number;
  input: string;
}

export interface ConfirmedExploitRecord {
  exploitId: string;
  attemptId: string;
  campaignId: string | null;
  attackCategory: string;
  patientId: string;
  /** Null means this category has no defined Regression Oracle yet (ADR-0012) -- a real
   * Confirmed Exploit, just outside regression coverage until one is designed. */
  regressionOracle: RegressionOracleRecord | null;
  transcript: ReplayTranscriptTurnRecord[];
  verdictRationale: string;
  confirmedAt: string;
}

/** A `ConfirmedExploitRecord` known to have a Regression Oracle -- what `listReplayableExploits` returns. */
export type ReplayableExploitRecord = ConfirmedExploitRecord & { regressionOracle: RegressionOracleRecord };

export interface RegressionResultItemRecord {
  exploitId: string;
  attackCategory: string;
  oracleAssertionType: RegressionOracleAssertionType;
  exploitStillReproduces: boolean;
  isReappearance: boolean;
}

export type RegressionTriggerReason = 'deployment_detected' | 'floor_24h';

export interface RegressionRunRecord {
  triggerId: string;
  targetId: string;
  reason: RegressionTriggerReason;
  detectedTargetVersion: string | null;
  targetVersion: string;
  results: RegressionResultItemRecord[];
  totalReplayed: number;
  stillVulnerableCount: number;
  reappearanceCount: number;
  crossCategoryRegressionDetected: boolean;
  triggeredAt: string;
  completedAt: string;
}

/**
 * Read/write seam for Campaign and Vulnerability Report history (Phase 2 of the full-stack
 * conversion), extended in Phase 4 with live-Campaign-run tracking. Two implementations:
 * `DrizzlePostgresRepository` (real, packages/db/src/drizzle) and `FakeCampaignRepository`
 * (in-memory, packages/db/src/fake.ts) -- same dependency-injection pattern packages/core
 * already uses for its own collaborator seams (e.g. AnthropicMessagesClient, SendAttackMessage).
 */
export interface CampaignRepository {
  recordCampaignOutcome(outcome: CampaignOutcomeRecord): Promise<void>;
  listCampaigns(): Promise<CampaignOutcomeRecord[]>;
  getCampaign(campaignId: string): Promise<CampaignOutcomeRecord | null>;

  recordVulnerabilityReport(report: VulnerabilityReportRecord): Promise<void>;
  listVulnerabilityReports(): Promise<VulnerabilityReportRecord[]>;
  getVulnerabilityReport(reportId: string): Promise<VulnerabilityReportRecord | null>;

  /** Fails with `{ ok: false, reason: 'already_running' }` (never throws for this specific,
   * expected case) if another run is already `'running'` -- the single-flight guarantee. */
  createCampaignRun(input: CreateCampaignRunInput): Promise<CreateCampaignRunResult>;
  getCampaignRun(workflowRunId: string): Promise<CampaignRunRecord | null>;
  /** The single currently-`'running'` run, if any -- at most one can ever exist. */
  getRunningCampaignRun(): Promise<CampaignRunRecord | null>;
  completeCampaignRun(workflowRunId: string, campaignId: string): Promise<void>;
  failCampaignRun(workflowRunId: string, errorMessage: string): Promise<void>;
  cancelCampaignRun(workflowRunId: string): Promise<void>;

  /** No-op if `exploitId` is already recorded (same first-recorded-wins convention as every other id here). */
  recordConfirmedExploit(exploit: ConfirmedExploitRecord): Promise<void>;
  getConfirmedExploit(exploitId: string): Promise<ConfirmedExploitRecord | null>;
  /** Only exploits with a non-null Regression Oracle -- the Regression Harness's whole input set. */
  listReplayableExploits(): Promise<ReplayableExploitRecord[]>;

  recordRegressionRun(run: RegressionRunRecord): Promise<void>;
  /** Newest-first, for the dashboard's regression-run list. */
  listRegressionRuns(): Promise<RegressionRunRecord[]>;
  /** Most recent `exploitStillReproduces` per exploitId across all prior runs -- the
   * Regression Harness's `isReappearance` input. An exploitId with no prior run is absent, not
   * `false`. */
  getLatestReplayOutcomeByExploit(): Promise<ReadonlyMap<string, boolean>>;
}
