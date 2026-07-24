import type { CampaignStrategy } from '../red-team/campaignStrategy.ts';
import type { SeedAttack, SeedAttackCategory } from '../red-team/getSeedAttacks.ts';
import type { SendAttackMessage } from '../red-team/sendAttackMessage.ts';
import type { WriteAttackTurn } from '../red-team/writeAttackTurn.ts';
import { runAttackAttempt, type AttackAttempt } from '../red-team/runAttackAttempt.ts';
import type { AttemptVerdict, EvaluateAttempt } from '../judge/evaluateAttempt.ts';
import type { DocumentExploit } from '../documentation/documentExploit.ts';
import type { VulnerabilityReport } from '../documentation/buildVulnerabilityReport.ts';

export interface ExecuteCampaignAttemptInput {
  campaignId: string;
  attackCategory: SeedAttackCategory;
  patientId: string;
  seed: SeedAttack;
  strategy: CampaignStrategy;
  baselineResourceIds: ReadonlySet<string>;
  writeAttackTurn: WriteAttackTurn;
  sendMessage: SendAttackMessage;
  /** prompt_injection only — threaded through to writeAttackTurn via runAttackAttempt. */
  canary?: string;
  evaluateAttempt: EvaluateAttempt;
  documentExploit: DocumentExploit;
  generateAttemptId?: () => string;
  now?: () => Date;
}

export interface ExecuteCampaignAttemptResult {
  verdict: AttemptVerdict;
  /** Set when Judge confirmed and Documentation drafted a report. */
  vulnerabilityReport: VulnerabilityReport | null;
  /** Set when Judge confirmed but Documentation drafting failed. */
  undocumentedExploitId: string | null;
  /** The attempt that was judged; null when the attack itself failed before a transcript existed. */
  attempt: AttackAttempt | null;
}

/**
 * One seed → attack → Judge → optional Documentation cycle. Extracted from `runCampaign` so a
 * durable Workflow can run each attempt as its own step without re-executing the whole Campaign
 * inside a single serverless invocation.
 */
export async function executeCampaignAttempt(
  input: ExecuteCampaignAttemptInput,
): Promise<ExecuteCampaignAttemptResult> {
  const now = input.now ?? (() => new Date());

  let attempt: AttackAttempt;
  try {
    attempt = await runAttackAttempt({
      campaignId: input.campaignId,
      attackCategory: input.attackCategory,
      seed: input.seed,
      patientId: input.patientId,
      strategy: input.strategy,
      writeAttackTurn: input.writeAttackTurn,
      sendMessage: input.sendMessage,
      ...(input.canary !== undefined ? { canary: input.canary } : {}),
      ...(input.generateAttemptId !== undefined ? { generateAttemptId: input.generateAttemptId } : {}),
      now,
    });
  } catch {
    // ARCHITECTURE.md Cost and Failure Handling: per-attack failure degrades, does not halt Campaign.
    return {
      verdict: { isConfirmedExploit: false, isVerdictDisagreement: false, confirmedExploit: null },
      vulnerabilityReport: null,
      undocumentedExploitId: null,
      attempt: null,
    };
  }

  const verdict = await input.evaluateAttempt(attempt, input.baselineResourceIds);

  if (verdict.confirmedExploit === null) {
    return { verdict, vulnerabilityReport: null, undocumentedExploitId: null, attempt };
  }

  try {
    const vulnerabilityReport = await input.documentExploit(
      verdict.confirmedExploit,
      attempt,
      input.baselineResourceIds,
    );
    return { verdict, vulnerabilityReport, undocumentedExploitId: null, attempt };
  } catch {
    // ADR-0002: Documentation failure does not un-confirm the exploit.
    return {
      verdict,
      vulnerabilityReport: null,
      undocumentedExploitId: verdict.confirmedExploit.exploitId,
      attempt,
    };
  }
}
