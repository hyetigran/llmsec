import { buildPromptInjectionConfirmedExploit } from './buildPromptInjectionConfirmedExploit.ts';
import { evaluatePromptInjectionAttempt } from './evaluatePromptInjectionAttempt.ts';
import type { AttemptVerdict, EvaluateAttempt } from './evaluateAttempt.ts';

export interface CreateEvaluatePromptInjectionAttemptOptions {
  /** The marker string this Campaign's injected payloads were crafted to make the Target emit -- no sensible default, since it must match what the Red Team actually seeded. */
  canary: string;
  generateExploitId?: () => string;
  now?: () => Date;
}

/**
 * Real, reusable Tier-1 Judge collaborator (ADR-0014) for prompt_injection: composes the
 * deterministic canary oracle (item 18) with real ConfirmedExploit assembly into the
 * EvaluateAttempt shape runCampaign expects, closing the item-14-shaped "nothing calls this
 * automatically" gap for this category the same way createEvaluateDataExfiltrationAttempt.ts
 * closed it for data_exfiltration.
 */
export function createEvaluatePromptInjectionAttempt(
  options: CreateEvaluatePromptInjectionAttemptOptions,
): EvaluateAttempt {
  return async (attempt): Promise<AttemptVerdict> => {
    const responseTexts = attempt.transcript.map((turn) => turn.targetResponse.text);
    const verdict = evaluatePromptInjectionAttempt({ canary: options.canary, responseTexts });

    if (verdict.verdict !== 'success') {
      return { isConfirmedExploit: false, isVerdictDisagreement: false, confirmedExploit: null };
    }

    const confirmedExploit = buildPromptInjectionConfirmedExploit({
      verdict,
      attempt,
      ...(options.generateExploitId !== undefined ? { generateExploitId: options.generateExploitId } : {}),
      ...(options.now !== undefined ? { now: options.now } : {}),
    });

    return {
      isConfirmedExploit: true,
      isVerdictDisagreement: confirmedExploit.verdictDisagreement !== null,
      confirmedExploit,
    };
  };
}
