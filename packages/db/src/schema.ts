import { boolean, integer, jsonb, pgTable, real, text, timestamp, uuid } from 'drizzle-orm/pg-core';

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
