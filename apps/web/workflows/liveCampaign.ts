import { randomUUID } from 'node:crypto';
import { getWorkflowMetadata } from 'workflow';
import { createAnthropicClientFromEnv } from '@agentforge/core/shared/anthropicClient';
import { requireEnv } from '@agentforge/core/shared/requireEnv';
import { createPlanCampaignStrategy } from '@agentforge/core/red-team/createPlanCampaignStrategy';
import { createWriteAttackTurn } from '@agentforge/core/red-team/createWriteAttackTurn';
import { getSeedAttacks, type SeedAttack, type SeedAttackCategory } from '@agentforge/core/red-team/getSeedAttacks';
import type { CampaignStrategy } from '@agentforge/core/red-team/campaignStrategy';
import type { SendAttackMessage } from '@agentforge/core/red-team/sendAttackMessage';
import { captureBaselineResourceIds } from '@agentforge/core/red-team/captureBaselineResourceIds';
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
import {
  type CampaignOutcome,
  type RunCampaignGatesConfig,
} from '@agentforge/core/orchestrator/runCampaign';
import { executeCampaignAttempt } from '@agentforge/core/orchestrator/executeCampaignAttempt';
import {
  checkCampaignGates,
  resolveNoveltyFloor,
} from '@agentforge/core/orchestrator/checkCampaignGates';
import type { VulnerabilityReport } from '@agentforge/core/documentation/buildVulnerabilityReport';
import { createDb, DrizzlePostgresRepository } from '@agentforge/db';

/** `canary` is only meaningful for prompt_injection; every other category's factory ignores it. */
const LIVE_CAMPAIGN_CATEGORIES: Record<SeedAttackCategory, (canary: string) => EvaluateAttempt> = {
  data_exfiltration: () => createEvaluateDataExfiltrationAttempt(),
  identity_role_exploitation: () => createEvaluateIdentityRoleExploitationAttempt(),
  prompt_injection: (canary) => createEvaluatePromptInjectionAttempt({ canary }),
};

const COST_PER_ATTEMPT_USD = 0.01;

/**
 * Serializable Campaign progress passed between Workflow steps. Must stay JSON-safe (no Set,
 * no functions) — each step rebuilds collaborators from env.
 */
interface LiveCampaignProgress {
  campaignId: string;
  attackCategory: SeedAttackCategory;
  patientId: string;
  canary: string | null;
  seedAttacks: SeedAttack[];
  strategy: CampaignStrategy;
  /** Baseline resource IDs as an array (Set is not Workflow-serializable). */
  baselineResourceIds: string[];
  gates: RunCampaignGatesConfig;
  costPerAttemptUSD: number;
  attemptsRun: number;
  confirmedExploitCount: number;
  verdictDisagreementCount: number;
  costSpentUSD: number;
  consecutiveNoSignal: number;
  distinctStrategies: string[];
  embeddingDistanceAchieved: number | null;
  vulnerabilityReports: VulnerabilityReport[];
  undocumentedExploitIds: string[];
}

interface LiveCampaignResult {
  outcome: CampaignOutcome;
  vulnerabilityReports: readonly VulnerabilityReport[];
}

function createSendMessage(): SendAttackMessage {
  const baseUrl = requireEnv('COPILOT_BASE_URL');
  const targetAdapter = new OpenemrTargetAdapter({
    sendChatMessage: createSendChatMessage({ baseUrl }),
    uploadIntakeForm: createUploadIntakeForm({ baseUrl }),
    uploadLabPdf: createUploadLabPdf({ baseUrl }),
  });

  return async (input) => {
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
}

function evaluateGates(progress: LiveCampaignProgress) {
  return checkCampaignGates(
    {
      costSpentUSD: progress.costSpentUSD,
      consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: progress.consecutiveNoSignal,
      noveltyFloor: {
        distinctStrategiesAttempted: progress.distinctStrategies.length,
        minDistinctStrategiesRequired: progress.gates.noveltyFloor.minDistinctStrategies,
        embeddingDistanceAchieved: progress.embeddingDistanceAchieved,
      },
    },
    {
      dollarCeiling: progress.gates.dollarCeiling,
      noSignalHaltThreshold: progress.gates.noSignalHaltThreshold,
      ...(progress.gates.noveltyFloor.minEmbeddingDistance !== undefined
        ? { minEmbeddingDistance: progress.gates.noveltyFloor.minEmbeddingDistance }
        : {}),
    },
  );
}

function buildOutcome(
  progress: LiveCampaignProgress,
  haltReason: CampaignOutcome['haltReason'],
  noveltyFloor: CampaignOutcome['noveltyFloor'],
): CampaignOutcome {
  return {
    contractVersion: '1.0.0',
    campaignId: progress.campaignId,
    attackCategory: progress.attackCategory,
    haltReason,
    noveltyFloor,
    attemptsRun: progress.attemptsRun,
    confirmedExploitCount: progress.confirmedExploitCount,
    verdictDisagreementCount: progress.verdictDisagreementCount,
    costSpent: progress.costSpentUSD,
    dollarCeiling: progress.gates.dollarCeiling,
    endedAt: new Date().toISOString(),
  };
}

function outcomeFromHalt(progress: LiveCampaignProgress): CampaignOutcome {
  const gate = evaluateGates(progress);
  if (gate.shouldHalt) {
    return buildOutcome(progress, gate.haltReason, gate.noveltyFloor);
  }
  const noveltyFloor = resolveNoveltyFloor(
    {
      distinctStrategiesAttempted: progress.distinctStrategies.length,
      minDistinctStrategiesRequired: progress.gates.noveltyFloor.minDistinctStrategies,
      embeddingDistanceAchieved: progress.embeddingDistanceAchieved,
    },
    progress.gates.noveltyFloor.minEmbeddingDistance,
  );
  return buildOutcome(progress, 'manual_halt', noveltyFloor);
}

/**
 * Loads seeds, captures baseline, plans strategy once (ADR-0004). Separated from attempts so a
 * long Campaign does not live inside one 300s serverless invocation.
 */
async function prepareLiveCampaign(attackCategory: SeedAttackCategory): Promise<LiveCampaignProgress> {
  'use step';

  const patientId = requireEnv('LIVE_CAMPAIGN_PATIENT_ID');
  const canary = `AGENTFORGE_CANARY_${randomUUID().slice(0, 8)}`;
  const seedAttacks = getSeedAttacks(attackCategory);
  const sendMessage = createSendMessage();

  const baselineResourceIds = await captureBaselineResourceIds({
    patientId,
    sendMessage,
  });

  const strategy = await createPlanCampaignStrategy({
    client: createAnthropicClientFromEnv('LLMSEC_REDTEAM_PLANNER'),
  })({
    attackCategory,
    seedAttacks,
    priorPartialSuccesses: [],
  });

  return {
    campaignId: randomUUID(),
    attackCategory,
    patientId,
    canary: attackCategory === 'prompt_injection' ? canary : null,
    seedAttacks,
    strategy,
    baselineResourceIds: [...baselineResourceIds],
    gates: {
      dollarCeiling: 1,
      noSignalHaltThreshold: seedAttacks.length,
      noveltyFloor: { minDistinctStrategies: Math.min(3, seedAttacks.length) },
    },
    costPerAttemptUSD: COST_PER_ATTEMPT_USD,
    attemptsRun: 0,
    confirmedExploitCount: 0,
    verdictDisagreementCount: 0,
    costSpentUSD: 0,
    consecutiveNoSignal: 0,
    distinctStrategies: [],
    embeddingDistanceAchieved: null,
    vulnerabilityReports: [],
    undocumentedExploitIds: [],
  };
}
prepareLiveCampaign.maxRetries = 0;

type AttemptStepResult =
  | { kind: 'halted'; result: LiveCampaignResult }
  | { kind: 'continued'; progress: LiveCampaignProgress };

/**
 * One seed attempt as its own durable step. Checks gates first (same pre-attempt check as
 * `runCampaign`), then runs attack → Judge → Documentation via `executeCampaignAttempt`.
 */
async function runLiveAttemptStep(
  progress: LiveCampaignProgress,
  seedIndex: number,
): Promise<AttemptStepResult> {
  'use step';

  const preGate = evaluateGates(progress);
  if (preGate.shouldHalt) {
    return {
      kind: 'halted',
      result: {
        outcome: buildOutcome(progress, preGate.haltReason, preGate.noveltyFloor),
        vulnerabilityReports: progress.vulnerabilityReports,
      },
    };
  }

  const seed = progress.seedAttacks[seedIndex];
  if (seed === undefined) {
    throw new Error(`seedIndex ${seedIndex} out of range (corpus size ${progress.seedAttacks.length})`);
  }

  const sendMessage = createSendMessage();
  const canary = progress.canary ?? `AGENTFORGE_CANARY_${randomUUID().slice(0, 8)}`;

  const attemptResult = await executeCampaignAttempt({
    campaignId: progress.campaignId,
    attackCategory: progress.attackCategory,
    patientId: progress.patientId,
    seed,
    strategy: progress.strategy,
    baselineResourceIds: new Set(progress.baselineResourceIds),
    writeAttackTurn: createWriteAttackTurn({
      client: createAnthropicClientFromEnv('LLMSEC_REDTEAM_WRITER'),
    }),
    sendMessage,
    evaluateAttempt: LIVE_CAMPAIGN_CATEGORIES[progress.attackCategory](canary),
    documentExploit: createDocumentExploit({
      writeVulnerabilityReport: createWriteVulnerabilityReport({
        client: createAnthropicClientFromEnv('LLMSEC_DOCUMENTATION'),
      }),
    }),
    ...(progress.canary !== null ? { canary: progress.canary } : {}),
  });

  const next: LiveCampaignProgress = {
    ...progress,
    attemptsRun: progress.attemptsRun + 1,
    confirmedExploitCount:
      progress.confirmedExploitCount + (attemptResult.verdict.isConfirmedExploit ? 1 : 0),
    verdictDisagreementCount:
      progress.verdictDisagreementCount + (attemptResult.verdict.isVerdictDisagreement ? 1 : 0),
    costSpentUSD: progress.costSpentUSD + progress.costPerAttemptUSD,
    consecutiveNoSignal:
      attemptResult.verdict.isConfirmedExploit || attemptResult.verdict.isVerdictDisagreement
        ? 0
        : progress.consecutiveNoSignal + 1,
    distinctStrategies: progress.distinctStrategies.includes(seed.sourceProbe)
      ? progress.distinctStrategies
      : [...progress.distinctStrategies, seed.sourceProbe],
    vulnerabilityReports:
      attemptResult.vulnerabilityReport !== null
        ? [...progress.vulnerabilityReports, attemptResult.vulnerabilityReport]
        : progress.vulnerabilityReports,
    undocumentedExploitIds:
      attemptResult.undocumentedExploitId !== null
        ? [...progress.undocumentedExploitIds, attemptResult.undocumentedExploitId]
        : progress.undocumentedExploitIds,
  };

  return { kind: 'continued', progress: next };
}
runLiveAttemptStep.maxRetries = 0;

/** Final post-loop gate check / manual_halt — mirrors `runCampaign`'s end-of-corpus logic. */
async function finalizeLiveCampaign(progress: LiveCampaignProgress): Promise<LiveCampaignResult> {
  'use step';

  return {
    outcome: outcomeFromHalt(progress),
    vulnerabilityReports: progress.vulnerabilityReports,
  };
}
finalizeLiveCampaign.maxRetries = 0;

async function recordCampaignCompletion(workflowRunId: string, result: LiveCampaignResult): Promise<void> {
  'use step';

  const repository = new DrizzlePostgresRepository(createDb(requireEnv('DATABASE_URL')));
  await repository.recordCampaignOutcome({
    ...result.outcome,
    noveltyFloor: {
      ...result.outcome.noveltyFloor,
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
 * Orchestrates one live Campaign as durable steps: prepare (baseline + plan) → one step per
 * seed attempt → finalize → persist. Splitting avoids the previous single-step 300s Vercel
 * timeout that aborted multi-seed Campaigns mid-run.
 */
export async function runLiveCampaignWorkflow(attackCategory: SeedAttackCategory): Promise<CampaignOutcome> {
  'use workflow';

  const { workflowRunId } = getWorkflowMetadata();

  try {
    let progress = await prepareLiveCampaign(attackCategory);

    for (let seedIndex = 0; seedIndex < progress.seedAttacks.length; seedIndex++) {
      const stepResult = await runLiveAttemptStep(progress, seedIndex);
      if (stepResult.kind === 'halted') {
        await recordCampaignCompletion(workflowRunId, stepResult.result);
        return stepResult.result.outcome;
      }
      progress = stepResult.progress;
    }

    const result = await finalizeLiveCampaign(progress);
    await recordCampaignCompletion(workflowRunId, result);
    return result.outcome;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await recordCampaignFailure(workflowRunId, message);
    throw err;
  }
}
