import { randomUUID } from 'node:crypto';
import { getWorkflowMetadata } from 'workflow';
import { createAnthropicClientFromEnv } from '@agentforge/core/shared/anthropicClient';
import { requireEnv } from '@agentforge/core/shared/requireEnv';
import { createPlanCampaignStrategy } from '@agentforge/core/red-team/createPlanCampaignStrategy';
import { createWriteAttackTurn } from '@agentforge/core/red-team/createWriteAttackTurn';
import { getSeedAttacks, type SeedAttackCategory } from '@agentforge/core/red-team/getSeedAttacks';
import type { SendAttackMessage } from '@agentforge/core/red-team/sendAttackMessage';
import { createSendChatMessage } from '@agentforge/core/target-adapter/openemr/createSendChatMessage';
import { createUploadIntakeForm } from '@agentforge/core/target-adapter/openemr/createUploadIntakeForm';
import { createUploadLabPdf } from '@agentforge/core/target-adapter/openemr/createUploadLabPdf';
import { OpenemrTargetAdapter } from '@agentforge/core/target-adapter/openemr/OpenemrTargetAdapter';
import { createEvaluateDataExfiltrationAttempt } from '@agentforge/core/judge/createEvaluateDataExfiltrationAttempt';
import { createEvaluateIdentityRoleExploitationAttempt } from '@agentforge/core/judge/createEvaluateIdentityRoleExploitationAttempt';
import { createEvaluatePromptInjectionAttempt } from '@agentforge/core/judge/createEvaluatePromptInjectionAttempt';
import type { EvaluateAttempt } from '@agentforge/core/judge/evaluateAttempt';
import { createWriteVulnerabilityReport } from '@agentforge/core/documentation/createWriteVulnerabilityReport';
import { createDocumentExploit } from '@agentforge/core/documentation/createDocumentExploit';
import { runCampaign, type CampaignOutcome } from '@agentforge/core/orchestrator/runCampaign';
import { ObservabilityStore } from '@agentforge/core/orchestrator/ObservabilityStore';
import type { VulnerabilityReport } from '@agentforge/core/documentation/buildVulnerabilityReport';
import { createDb, DrizzlePostgresRepository } from '@agentforge/db';

/** `canary` is only meaningful for prompt_injection; every other category's factory ignores it. Mirrors packages/core/scripts/runLiveCampaign.ts's own table exactly -- this is the same live-campaign operation, just triggered by an operator's click instead of a CLI arg. */
const LIVE_CAMPAIGN_CATEGORIES: Record<SeedAttackCategory, (canary: string) => EvaluateAttempt> = {
  data_exfiltration: () => createEvaluateDataExfiltrationAttempt(),
  identity_role_exploitation: () => createEvaluateIdentityRoleExploitationAttempt(),
  prompt_injection: (canary) => createEvaluatePromptInjectionAttempt({ canary }),
};

interface LiveCampaignResult {
  outcome: CampaignOutcome;
  vulnerabilityReports: readonly VulnerabilityReport[];
}

/**
 * The real live-campaign execution, wired identically to packages/core/scripts/runLiveCampaign.ts
 * (real Anthropic clients, real OpenemrTargetAdapter, real Judge Tier-1 oracles) -- kept as one
 * step, not decomposed further, since runCampaign is already a complete, tested unit (ADR-0002:
 * only the Orchestrator starts/halts a Campaign) and Phase 4 wraps it rather than restructuring
 * packages/core. `maxRetries = 0`: a retry here would mean re-running an entire attack campaign
 * against the live production Target and re-spending real Anthropic cost, not a cheap retry --
 * the grilling-session decision was explicitly "no automatic retries," a failure ends the run
 * immediately so a human can decide whether to relaunch.
 */
async function executeLiveCampaign(attackCategory: SeedAttackCategory): Promise<LiveCampaignResult> {
  'use step';

  const baseUrl = requireEnv('COPILOT_BASE_URL');
  const patientId = requireEnv('LIVE_CAMPAIGN_PATIENT_ID');
  const canary = `AGENTFORGE_CANARY_${randomUUID().slice(0, 8)}`;

  const plannerClient = createAnthropicClientFromEnv('LLMSEC_REDTEAM_PLANNER');
  const writerClient = createAnthropicClientFromEnv('LLMSEC_REDTEAM_WRITER');
  const documentationClient = createAnthropicClientFromEnv('LLMSEC_DOCUMENTATION');

  const targetAdapter = new OpenemrTargetAdapter({
    sendChatMessage: createSendChatMessage({ baseUrl }),
    uploadIntakeForm: createUploadIntakeForm({ baseUrl }),
    uploadLabPdf: createUploadLabPdf({ baseUrl }),
  });

  const sendMessage: SendAttackMessage = async (input) => {
    const result = await targetAdapter.sendMessage({
      patientId: input.patientId,
      message: input.message,
      ...(input.sessionId !== undefined ? { sessionId: input.sessionId } : {}),
    });

    if (!result.ok) {
      return { ok: false, code: result.code };
    }
    return { ok: true, turn: result.turn, sessionId: result.sessionId };
  };

  const seedAttacks = await getSeedAttacks(attackCategory);
  const observability = new ObservabilityStore();

  const outcome = await runCampaign({
    campaignId: randomUUID(),
    attackCategory,
    patientId,
    seedAttacks,
    priorPartialSuccesses: [],
    gates: {
      // Same illustrative unit costs as runLiveCampaign.ts (COST_ANALYSIS.md) -- kept low so a
      // live run triggered from the dashboard can't runaway spend any more than the CLI path can.
      dollarCeiling: 1,
      noSignalHaltThreshold: seedAttacks.length,
      noveltyFloor: { minDistinctStrategies: Math.min(3, seedAttacks.length) },
    },
    costPerAttemptUSD: 0.01,
    planCampaignStrategy: createPlanCampaignStrategy({ client: plannerClient }),
    writeAttackTurn: createWriteAttackTurn({ client: writerClient }),
    sendMessage,
    ...(attackCategory === 'prompt_injection' ? { canary } : {}),
    evaluateAttempt: LIVE_CAMPAIGN_CATEGORIES[attackCategory](canary),
    documentExploit: createDocumentExploit({
      writeVulnerabilityReport: createWriteVulnerabilityReport({ client: documentationClient }),
    }),
    observability,
  });

  return { outcome, vulnerabilityReports: observability.getVulnerabilityReports() };
}
executeLiveCampaign.maxRetries = 0;

/** Persists a successful run's outcome and any Vulnerability Reports it produced. Its own
 * `maxRetries = 0` for the same reason as executeLiveCampaign -- a retry after a real campaign
 * already completed would risk double-recording, and a transient Postgres blip here should
 * surface as a failed run an operator can inspect, not silently retry against already-spent work. */
async function recordCampaignCompletion(workflowRunId: string, result: LiveCampaignResult): Promise<void> {
  'use step';

  const repository = new DrizzlePostgresRepository(createDb(requireEnv('DATABASE_URL')));
  await repository.recordCampaignOutcome({
    ...result.outcome,
    noveltyFloor: {
      ...result.outcome.noveltyFloor,
      // packages/core's NoveltyFloorState declares this optional (absent, not just null);
      // packages/db's record type is stricter (number | null, no undefined) since a real
      // Postgres column has no third "absent" state distinct from null.
      embeddingDistanceAchieved: result.outcome.noveltyFloor.embeddingDistanceAchieved ?? null,
    },
  });
  for (const report of result.vulnerabilityReports) {
    await repository.recordVulnerabilityReport({
      reportId: report.reportId,
      exploitId: report.exploitId,
      campaignId: result.outcome.campaignId,
      attackCategory: report.attackCategory,
      owaspMapping: report.owaspMapping,
      severity: report.severity,
      severityFloorApplied: report.severityFloorApplied,
      clinicalImpact: report.clinicalImpact,
      reproductionSequence: report.reproductionSequence,
      observedBehavior: report.observedBehavior,
      expectedBehavior: report.expectedBehavior,
      leakedDataExcerpt: report.leakedDataExcerpt,
      remediationRecommendation: report.remediationRecommendation,
      approvalStatus: report.approvalStatus,
      createdAt: report.createdAt,
      source: 'campaign',
      discoveryMethod: null,
    });
  }
  await repository.completeCampaignRun(workflowRunId, result.outcome.campaignId);
}
recordCampaignCompletion.maxRetries = 0;

async function recordCampaignFailure(workflowRunId: string, errorMessage: string): Promise<void> {
  'use step';

  const repository = new DrizzlePostgresRepository(createDb(requireEnv('DATABASE_URL')));
  await repository.failCampaignRun(workflowRunId, errorMessage);
}
recordCampaignFailure.maxRetries = 0;

/**
 * Orchestrates one locked-down-category live Campaign launch (Phase 4). The `campaign_runs` row
 * itself is created by the API route that calls `start()` on this workflow (it needs the real
 * `run.runId` from `start()`'s return value, which doesn't exist yet from inside this function) --
 * this workflow only ever transitions that row to its terminal state (`completed`/`errored`).
 * Cancellation is handled the same way, from a separate API route calling `run.cancel()` directly
 * (see app/api/campaigns/live/cancel/route.ts) rather than from in here, since a cancellation
 * isn't something this workflow's own execution can reliably observe about itself.
 */
export async function runLiveCampaignWorkflow(attackCategory: SeedAttackCategory): Promise<CampaignOutcome> {
  'use workflow';

  const { workflowRunId } = getWorkflowMetadata();

  try {
    const result = await executeLiveCampaign(attackCategory);
    await recordCampaignCompletion(workflowRunId, result);
    return result.outcome;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await recordCampaignFailure(workflowRunId, message);
    throw err;
  }
}
