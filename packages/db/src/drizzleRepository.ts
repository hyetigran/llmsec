import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { campaignRuns, campaigns, vulnerabilityReports } from './schema.ts';
import type {
  CampaignOutcomeRecord,
  CampaignRepository,
  CampaignRunRecord,
  CreateCampaignRunInput,
  CreateCampaignRunResult,
  VulnerabilityReportRecord,
} from './repository.ts';

/** Postgres error code for a unique-constraint violation -- how the single-flight index's
 * conflict actually surfaces from `pg`, since Drizzle has no typed representation for it. */
const UNIQUE_VIOLATION = '23505';

/** Drizzle wraps the real `pg` error (which carries `.code`) in its own `DrizzleQueryError`,
 * under `.cause` -- verified against a real unique-violation from the single-flight index, not
 * assumed from Drizzle's types (it has none for this). */
function isUniqueViolation(err: unknown): boolean {
  const code = (err as { cause?: { code?: unknown } } | null)?.cause?.code;
  return code === UNIQUE_VIOLATION;
}

function toCampaignRunRecord(row: typeof campaignRuns.$inferSelect): CampaignRunRecord {
  return {
    workflowRunId: row.workflowRunId,
    attackCategory: row.attackCategory,
    status: row.status as CampaignRunRecord['status'],
    launchedByUserId: row.launchedByUserId,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
    errorMessage: row.errorMessage,
    campaignId: row.campaignId,
  };
}

function toCampaignRecord(row: typeof campaigns.$inferSelect): CampaignOutcomeRecord {
  return {
    campaignId: row.campaignId,
    attackCategory: row.attackCategory,
    haltReason: row.haltReason,
    noveltyFloor: {
      distinctStrategiesAttempted: row.distinctStrategiesAttempted,
      minDistinctStrategiesRequired: row.minDistinctStrategiesRequired,
      embeddingDistanceAchieved: row.embeddingDistanceAchieved,
      cleared: row.noveltyFloorCleared,
    },
    attemptsRun: row.attemptsRun,
    confirmedExploitCount: row.confirmedExploitCount,
    verdictDisagreementCount: row.verdictDisagreementCount,
    costSpent: row.costSpent,
    dollarCeiling: row.dollarCeiling,
    endedAt: row.endedAt.toISOString(),
  };
}

function toVulnerabilityReportRecord(row: typeof vulnerabilityReports.$inferSelect): VulnerabilityReportRecord {
  return {
    reportId: row.reportId,
    exploitId: row.exploitId,
    campaignId: row.campaignId,
    attackCategory: row.attackCategory,
    owaspMapping: {
      owaspLlmTop10: row.owaspLlmTop10,
      owaspWebTop10: row.owaspWebTop10,
    },
    severity: row.severity as VulnerabilityReportRecord['severity'],
    severityFloorApplied: row.severityFloorApplied,
    clinicalImpact: row.clinicalImpact,
    reproductionSequence: row.reproductionSequence,
    observedBehavior: row.observedBehavior,
    expectedBehavior: row.expectedBehavior,
    leakedDataExcerpt: row.leakedDataExcerpt,
    remediationRecommendation: row.remediationRecommendation,
    approvalStatus: row.approvalStatus as VulnerabilityReportRecord['approvalStatus'],
    createdAt: row.createdAt.toISOString(),
    source: row.source as VulnerabilityReportRecord['source'],
    discoveryMethod: row.discoveryMethod,
  };
}

/** Real Postgres-backed CampaignRepository (Drizzle). `db` is injected, not constructed here -- see createDb.ts for the one place a real connection is opened. */
export class DrizzlePostgresRepository implements CampaignRepository {
  constructor(private readonly db: NodePgDatabase) {}

  async recordCampaignOutcome(outcome: CampaignOutcomeRecord): Promise<void> {
    await this.db
      .insert(campaigns)
      .values({
        campaignId: outcome.campaignId,
        attackCategory: outcome.attackCategory,
        haltReason: outcome.haltReason,
        distinctStrategiesAttempted: outcome.noveltyFloor.distinctStrategiesAttempted,
        minDistinctStrategiesRequired: outcome.noveltyFloor.minDistinctStrategiesRequired,
        embeddingDistanceAchieved: outcome.noveltyFloor.embeddingDistanceAchieved,
        noveltyFloorCleared: outcome.noveltyFloor.cleared,
        attemptsRun: outcome.attemptsRun,
        confirmedExploitCount: outcome.confirmedExploitCount,
        verdictDisagreementCount: outcome.verdictDisagreementCount,
        costSpent: outcome.costSpent,
        dollarCeiling: outcome.dollarCeiling,
        endedAt: new Date(outcome.endedAt),
      })
      .onConflictDoNothing({ target: campaigns.campaignId });
  }

  async listCampaigns(): Promise<CampaignOutcomeRecord[]> {
    const rows = await this.db.select().from(campaigns).orderBy(campaigns.endedAt);
    return rows.map(toCampaignRecord);
  }

  async getCampaign(campaignId: string): Promise<CampaignOutcomeRecord | null> {
    const rows = await this.db.select().from(campaigns).where(eq(campaigns.campaignId, campaignId)).limit(1);
    return rows[0] ? toCampaignRecord(rows[0]) : null;
  }

  async recordVulnerabilityReport(report: VulnerabilityReportRecord): Promise<void> {
    await this.db
      .insert(vulnerabilityReports)
      .values({
        reportId: report.reportId,
        exploitId: report.exploitId,
        campaignId: report.campaignId,
        attackCategory: report.attackCategory,
        owaspLlmTop10: report.owaspMapping.owaspLlmTop10,
        owaspWebTop10: report.owaspMapping.owaspWebTop10,
        severity: report.severity,
        severityFloorApplied: report.severityFloorApplied,
        clinicalImpact: report.clinicalImpact,
        reproductionSequence: report.reproductionSequence,
        observedBehavior: report.observedBehavior,
        expectedBehavior: report.expectedBehavior,
        leakedDataExcerpt: report.leakedDataExcerpt,
        remediationRecommendation: report.remediationRecommendation,
        approvalStatus: report.approvalStatus,
        createdAt: new Date(report.createdAt),
        source: report.source,
        discoveryMethod: report.discoveryMethod,
      })
      .onConflictDoNothing({ target: vulnerabilityReports.reportId });
  }

  async listVulnerabilityReports(): Promise<VulnerabilityReportRecord[]> {
    const rows = await this.db.select().from(vulnerabilityReports).orderBy(vulnerabilityReports.createdAt);
    return rows.map(toVulnerabilityReportRecord);
  }

  async getVulnerabilityReport(reportId: string): Promise<VulnerabilityReportRecord | null> {
    const rows = await this.db
      .select()
      .from(vulnerabilityReports)
      .where(eq(vulnerabilityReports.reportId, reportId))
      .limit(1);
    return rows[0] ? toVulnerabilityReportRecord(rows[0]) : null;
  }

  async createCampaignRun(input: CreateCampaignRunInput): Promise<CreateCampaignRunResult> {
    try {
      await this.db.insert(campaignRuns).values({
        workflowRunId: input.workflowRunId,
        attackCategory: input.attackCategory,
        status: 'running',
        launchedByUserId: input.launchedByUserId,
      });
      return { ok: true };
    } catch (err) {
      if (isUniqueViolation(err)) {
        return { ok: false, reason: 'already_running' };
      }
      throw err;
    }
  }

  async getCampaignRun(workflowRunId: string): Promise<CampaignRunRecord | null> {
    const rows = await this.db
      .select()
      .from(campaignRuns)
      .where(eq(campaignRuns.workflowRunId, workflowRunId))
      .limit(1);
    return rows[0] ? toCampaignRunRecord(rows[0]) : null;
  }

  async getRunningCampaignRun(): Promise<CampaignRunRecord | null> {
    const rows = await this.db.select().from(campaignRuns).where(eq(campaignRuns.status, 'running')).limit(1);
    return rows[0] ? toCampaignRunRecord(rows[0]) : null;
  }

  async completeCampaignRun(workflowRunId: string, campaignId: string): Promise<void> {
    await this.db
      .update(campaignRuns)
      .set({ status: 'completed', campaignId, endedAt: new Date() })
      .where(eq(campaignRuns.workflowRunId, workflowRunId));
  }

  async failCampaignRun(workflowRunId: string, errorMessage: string): Promise<void> {
    await this.db
      .update(campaignRuns)
      .set({ status: 'errored', errorMessage, endedAt: new Date() })
      .where(eq(campaignRuns.workflowRunId, workflowRunId));
  }

  async cancelCampaignRun(workflowRunId: string): Promise<void> {
    await this.db
      .update(campaignRuns)
      .set({ status: 'cancelled', endedAt: new Date() })
      .where(eq(campaignRuns.workflowRunId, workflowRunId));
  }
}
