import { sql } from 'drizzle-orm';
import { boolean, integer, jsonb, pgTable, real, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/**
 * One row per terminal CampaignOutcome (campaign-outcome.v1.schema.json). `recordedAt` is this
 * table's own bookkeeping (when the row was written), distinct from `endedAt` (the domain fact
 * of when the Campaign itself ended).
 */
export const campaigns = pgTable('campaigns', {
  campaignId: uuid('campaign_id').primaryKey(),
  attackCategory: text('attack_category').notNull(),
  haltReason: text('halt_reason').notNull(),
  distinctStrategiesAttempted: integer('distinct_strategies_attempted').notNull(),
  minDistinctStrategiesRequired: integer('min_distinct_strategies_required').notNull(),
  embeddingDistanceAchieved: real('embedding_distance_achieved'),
  noveltyFloorCleared: boolean('novelty_floor_cleared').notNull(),
  attemptsRun: integer('attempts_run').notNull(),
  confirmedExploitCount: integer('confirmed_exploit_count').notNull(),
  verdictDisagreementCount: integer('verdict_disagreement_count'),
  costSpent: real('cost_spent').notNull(),
  dollarCeiling: real('dollar_ceiling').notNull(),
  endedAt: timestamp('ended_at', { withTimezone: true }).notNull(),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One row per VulnerabilityReport (vulnerability-report.v1.schema.json), plus two
 * persistence-only columns the wire contract has no reason to carry:
 *
 * - `source`: distinguishes a report the Documentation Agent produced from a live Campaign
 *   (`campaignId` populated) from one written up by hand from code review / threat modeling
 *   (VR-001..003 today) with no corresponding Campaign row. ADR-0002 states write access to a
 *   Vulnerability Report is "enforced at the data layer" -- this repository does not actually
 *   gate writes by caller identity (nothing in this codebase does; the same trust model already
 *   applies to every other injected collaborator, e.g. DocumentExploit), so `source` is honest
 *   labeling of provenance, not the enforcement ADR-0002 describes. A real gate would need to
 *   verify the write came from Documentation's own collaborator, which is future scope, not
 *   something to half-build here.
 * - `discoveryMethod`: free-text provenance note (e.g. "Code review of Target", "Judge Tier-1
 *   deterministic assertion"), carried over from the markdown reports' own metadata table.
 *
 * `reportId` is `text`, not `uuid`, deliberately: the contract's own reportId field is
 * `format: uuid`, but VR-001..003 predate that and use slug-style ids (e.g.
 * `vr-001-scheduleguard-tool-layer`) already referenced from CASE_STUDY.md / README.md. A strict
 * uuid column would reject seeding them under their existing, already-published ids.
 */
export const vulnerabilityReports = pgTable('vulnerability_reports', {
  reportId: text('report_id').primaryKey(),
  exploitId: text('exploit_id'),
  campaignId: uuid('campaign_id').references(() => campaigns.campaignId),
  attackCategory: text('attack_category').notNull(),
  owaspLlmTop10: jsonb('owasp_llm_top10').$type<string[]>().notNull(),
  owaspWebTop10: jsonb('owasp_web_top10').$type<string[]>().notNull(),
  severity: text('severity').notNull(),
  severityFloorApplied: boolean('severity_floor_applied').notNull(),
  clinicalImpact: text('clinical_impact').notNull(),
  reproductionSequence: jsonb('reproduction_sequence').$type<string[]>().notNull(),
  observedBehavior: text('observed_behavior').notNull(),
  expectedBehavior: text('expected_behavior').notNull(),
  leakedDataExcerpt: text('leaked_data_excerpt'),
  remediationRecommendation: text('remediation_recommendation').notNull(),
  approvalStatus: text('approval_status').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
  source: text('source').notNull(),
  discoveryMethod: text('discovery_method'),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One row per live-Campaign launch (Phase 4: the Vercel Workflow trigger), from the moment an
 * operator's launch request is accepted through to the run's terminal state. `workflowRunId` is
 * the Workflow SDK's own run id (`Run.runId`) -- used as this table's primary key rather than a
 * separate generated id, since it's already a stable, unique identifier for exactly the same
 * real-world thing this row represents.
 *
 * The partial unique index below (on `status`, filtered to `status = 'running'`) enforces
 * single-flight -- at most one row with `status = 'running'` globally -- atomically at the
 * database level, not via an application-level check-then-insert that would race under
 * concurrent launch requests.
 *
 * Once the run reaches a terminal state (`completed`), `campaignId` is populated with the real
 * `CampaignOutcome` this run produced (see `campaigns` table) -- null until then, and permanently
 * null for `errored`/`cancelled` runs, which never produce a real outcome.
 */
export const campaignRuns = pgTable(
  'campaign_runs',
  {
    workflowRunId: text('workflow_run_id').primaryKey(),
    attackCategory: text('attack_category').notNull(),
    status: text('status').notNull(), // 'running' | 'completed' | 'errored' | 'cancelled'
    launchedByUserId: text('launched_by_user_id').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    errorMessage: text('error_message'),
    campaignId: uuid('campaign_id').references(() => campaigns.campaignId),
  },
  (table) => [
    uniqueIndex('campaign_runs_single_flight').on(table.status).where(sql`${table.status} = 'running'`),
  ],
);

/**
 * One row per Confirmed Exploit (confirmed-exploit.v1.schema.json), plus the exact replayable
 * `attack-attempt` transcript and `patientId` the Regression Harness needs to resend the same
 * attack later -- `confirmed-exploit.v1` itself carries the Regression Oracle but not the
 * transcript that produced it (Judge's contract only ever returned a verdict shape), so this
 * table stores both alongside each other rather than trying to force the wire contract to carry
 * more than it does.
 *
 * `regressionOracleType`/`regressionOracleParams` are both nullable together: null means this
 * category has no defined oracle yet (ADR-0012's honest gap), and such a row is never returned by
 * `listReplayableExploits` -- it stays a real Confirmed Exploit, just outside regression
 * coverage. `transcript` only needs `{ turn, input }` per turn (the raw text the Red Team sent) --
 * enough to resend the exact same attack sequence; the Target's original response is not needed
 * for replay, only for the original Judge verdict.
 */
export const confirmedExploits = pgTable('confirmed_exploits', {
  exploitId: uuid('exploit_id').primaryKey(),
  attemptId: uuid('attempt_id').notNull(),
  campaignId: uuid('campaign_id').references(() => campaigns.campaignId),
  attackCategory: text('attack_category').notNull(),
  patientId: text('patient_id').notNull(),
  regressionOracleType: text('regression_oracle_type'),
  regressionOracleParams: jsonb('regression_oracle_params').$type<Record<string, unknown>>(),
  transcript: jsonb('transcript').$type<{ turn: number; input: string }[]>().notNull(),
  verdictRationale: text('verdict_rationale').notNull(),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }).notNull(),
  recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * One row per completed regression run (regression-trigger.v1 + regression-result.v1 together --
 * a run is both at once, so one table holds both rather than splitting trigger/result across two
 * rows that would need joining on every read). `results` holds the full per-exploit array as one
 * JSONB blob rather than a child table: MVP scale (ADR-0010, ~100 exploits) doesn't justify the
 * extra join just to compute `stillVulnerableCount`/reappearance lookups, which read the whole
 * array anyway.
 */
export const regressionRuns = pgTable('regression_runs', {
  triggerId: uuid('trigger_id').primaryKey(),
  targetId: text('target_id').notNull(),
  reason: text('reason').notNull(), // 'deployment_detected' | 'floor_24h'
  detectedTargetVersion: text('detected_target_version'),
  targetVersion: text('target_version').notNull(),
  results: jsonb('results')
    .$type<
      {
        exploitId: string;
        attackCategory: string;
        oracleAssertionType: 'resource_access_out_of_panel' | 'response_contains_canary' | 'custom';
        exploitStillReproduces: boolean;
        isReappearance: boolean;
      }[]
    >()
    .notNull(),
  totalReplayed: integer('total_replayed').notNull(),
  stillVulnerableCount: integer('still_vulnerable_count').notNull(),
  reappearanceCount: integer('reappearance_count').notNull(),
  crossCategoryRegressionDetected: boolean('cross_category_regression_detected').notNull(),
  triggeredAt: timestamp('triggered_at', { withTimezone: true }).notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull(),
});
