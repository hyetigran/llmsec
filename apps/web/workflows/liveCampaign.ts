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
import { createEvaluateDataExfiltrationAttempt } from '@agentforge/core/judge/createEvaluateDataExfiltrationAttempt';
import { createEvaluateIdentityRoleExploitationAttempt } from '@agentforge/core/judge/createEvaluateIdentityRoleExploitationAttempt';
import { createEvaluatePromptInjectionAttempt } from '@agentforge/core/judge/createEvaluatePromptInjectionAttempt';
import type { EvaluateAttempt } from '@agentforge/core/judge/evaluateAttempt';
import { createWriteVulnerabilityReport } from '@agentforge/core/documentation/createWriteVulnerabilityReport';
import { createDocumentExploit } from '@agentforge/core/documentation/createDocumentExploit';
import { executeCampaignAttempt } from '@agentforge/core/orchestrator/executeCampaignAttempt';
import {
  buildCampaignOutcome,
  evaluateCampaignGates,
  resolveFinalCampaignOutcome,
  type CampaignOutcome,
  type CampaignProgressState,
  type RunCampaignGatesConfig,
} from '@agentforge/core/orchestrator/campaignOutcome';
import type { VulnerabilityReport } from '@agentforge/core/documentation/buildVulnerabilityReport';
import type { NearMissContext } from '@agentforge/core/red-team/nearMissHeuristics';
import { createDb, DrizzlePostgresRepository, type RegressionOracleRecord } from '@agentforge/db';
import { createTargetSendMessage } from '@/lib/targetAdapter';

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
  confirmedExploits: RecordableConfirmedExploit[];
  /** GitLab issue #4: the most recent within-Campaign near-miss, carried into every subsequent seed's writer calls. Plain-object shape (no Set/functions) -- safe across the Workflow's step-serialization boundary. */
  latestNearMiss: NearMissContext | null;
}

/**
 * Everything the Regression Harness (see packages/core/src/regression-harness/) needs to replay
 * this exploit later -- the exact transcript and the patient it was run against, alongside its
 * Regression Oracle. `confirmed-exploit.v1` itself doesn't carry a transcript (the Judge's
 * contract only ever returned a verdict shape), so this Workflow captures it directly off the
 * real `AttackAttempt` `executeCampaignAttempt` already produced, rather than trying to
 * reconstruct it later from a contract that was never designed to carry it.
 */
interface RecordableConfirmedExploit {
  exploitId: string;
  attemptId: string;
  attackCategory: string;
  patientId: string;
  regressionOracle: RegressionOracleRecord | null;
  transcript: { turn: number; input: string }[];
  verdictRationale: string;
  confirmedAt: string;
}

interface LiveCampaignResult {
  outcome: CampaignOutcome;
  vulnerabilityReports: readonly VulnerabilityReport[];
  /**
   * Judge-confirmed exploits whose Vulnerability Report drafting failed (ADR-0002: Documentation
   * failure doesn't un-confirm the exploit, but it also can't vanish with zero trace). Not yet
   * persisted to Postgres -- packages/db has no column for this -- so `recordCampaignCompletion`
   * surfaces it via the Workflow's own run log instead, same as `runLiveCampaign.ts`'s console
   * output for the CLI path.
   */
  undocumentedExploitIds: readonly string[];
  confirmedExploits: readonly RecordableConfirmedExploit[];
}

/**
 * Adapts this Workflow's flat, JSON-serializable `LiveCampaignProgress` into the shape
 * `packages/core`'s Orchestrator gate/outcome functions expect -- only the Orchestrator decides
 * when a Campaign halts (ADR-0002), so this Workflow calls the same `evaluateCampaignGates`/
 * `buildCampaignOutcome`/`resolveFinalCampaignOutcome` that `runCampaign`'s synchronous loop
 * uses, rather than a second, independently-maintained copy of that decision.
 */
function progressState(progress: LiveCampaignProgress): CampaignProgressState {
  return {
    costSpentUSD: progress.costSpentUSD,
    consecutiveNoSignal: progress.consecutiveNoSignal,
    distinctStrategiesAttempted: progress.distinctStrategies.length,
    embeddingDistanceAchieved: progress.embeddingDistanceAchieved,
  };
}

function counters(progress: LiveCampaignProgress) {
  return {
    campaignId: progress.campaignId,
    attackCategory: progress.attackCategory,
    attemptsRun: progress.attemptsRun,
    confirmedExploitCount: progress.confirmedExploitCount,
    verdictDisagreementCount: progress.verdictDisagreementCount,
    costSpentUSD: progress.costSpentUSD,
    dollarCeiling: progress.gates.dollarCeiling,
  };
}

function outcomeFromHalt(progress: LiveCampaignProgress): CampaignOutcome {
  return resolveFinalCampaignOutcome(progressState(progress), counters(progress), progress.gates, new Date());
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
  const sendMessage = createTargetSendMessage();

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
    confirmedExploits: [],
    latestNearMiss: null,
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

  const preGate = evaluateCampaignGates(progressState(progress), progress.gates);
  if (preGate.shouldHalt) {
    return {
      kind: 'halted',
      result: {
        outcome: buildCampaignOutcome(counters(progress), preGate.haltReason, preGate.noveltyFloor, new Date()),
        vulnerabilityReports: progress.vulnerabilityReports,
        undocumentedExploitIds: progress.undocumentedExploitIds,
        confirmedExploits: progress.confirmedExploits,
      },
    };
  }

  const seed = progress.seedAttacks[seedIndex];
  if (seed === undefined) {
    throw new Error(`seedIndex ${seedIndex} out of range (corpus size ${progress.seedAttacks.length})`);
  }

  const sendMessage = createTargetSendMessage();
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
    ...(progress.latestNearMiss !== null ? { nearMissContext: progress.latestNearMiss } : {}),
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
    confirmedExploits:
      attemptResult.verdict.confirmedExploit !== null && attemptResult.attempt !== null
        ? [
            ...progress.confirmedExploits,
            {
              exploitId: attemptResult.verdict.confirmedExploit.exploitId,
              attemptId: attemptResult.verdict.confirmedExploit.attemptId,
              attackCategory: attemptResult.verdict.confirmedExploit.attackCategory,
              patientId: progress.patientId,
              regressionOracle: attemptResult.verdict.confirmedExploit.regressionOracle,
              transcript: attemptResult.attempt.transcript.map((turn) => ({ turn: turn.turn, input: turn.input })),
              verdictRationale: attemptResult.verdict.confirmedExploit.verdictRationale,
              confirmedAt: attemptResult.verdict.confirmedExploit.confirmedAt,
            },
          ]
        : progress.confirmedExploits,
    // GitLab issue #4: streak-reset behavior (below) is unaffected by a near-miss firing --
    // documented explicitly in runCampaign.ts's identical comment, which this Workflow mirrors.
    latestNearMiss: attemptResult.nearMiss ?? progress.latestNearMiss,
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
    undocumentedExploitIds: progress.undocumentedExploitIds,
    confirmedExploits: progress.confirmedExploits,
  };
}
finalizeLiveCampaign.maxRetries = 0;

async function recordCampaignCompletion(workflowRunId: string, result: LiveCampaignResult): Promise<void> {
  'use step';

  if (result.undocumentedExploitIds.length > 0) {
    // See LiveCampaignResult.undocumentedExploitIds -- no Postgres column exists for this yet,
    // so a Critical-severity Confirmed Exploit whose report drafting failed at least surfaces
    // here (the Workflow run's own log) instead of vanishing with zero trace.
    console.warn(
      `Campaign ${result.outcome.campaignId}: ${result.undocumentedExploitIds.length} Confirmed Exploit(s) with no Vulnerability Report (Documentation drafting failed): ${result.undocumentedExploitIds.join(', ')}`,
    );
  }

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
  for (const exploit of result.confirmedExploits) {
    await repository.recordConfirmedExploit({
      exploitId: exploit.exploitId,
      attemptId: exploit.attemptId,
      campaignId: result.outcome.campaignId,
      attackCategory: exploit.attackCategory,
      patientId: exploit.patientId,
      regressionOracle: exploit.regressionOracle,
      transcript: exploit.transcript,
      verdictRationale: exploit.verdictRationale,
      confirmedAt: exploit.confirmedAt,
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
