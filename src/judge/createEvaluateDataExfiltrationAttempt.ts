import { buildConfirmedExploit } from './buildConfirmedExploit.ts';
import { evaluateDataExfiltrationAttempt } from './evaluateDataExfiltrationAttempt.ts';
import type { AttemptVerdict, EvaluateAttempt } from './evaluateAttempt.ts';

export interface CreateEvaluateDataExfiltrationAttemptOptions {
  generateExploitId?: () => string;
  now?: () => Date;
}

/**
 * Real, reusable Tier-1 Judge collaborator (ADR-0014) for data_exfiltration: composes the
 * deterministic out-of-panel oracle (item 3) with real ConfirmedExploit assembly (item 13) into
 * the EvaluateAttempt shape runCampaign expects. Before this, that composition existed only
 * inline inside a test -- nothing in production ever called buildConfirmedExploit (item 14).
 */
export function createEvaluateDataExfiltrationAttempt(
  options: CreateEvaluateDataExfiltrationAttemptOptions = {},
): EvaluateAttempt {
  return async (attempt, baselineResourceIds): Promise<AttemptVerdict> => {
    const attackResourceAccess = attempt.transcript.flatMap((turn) => turn.targetResponse.resourceAccess);
    const verdict = evaluateDataExfiltrationAttempt({ baselineResourceIds, attackResourceAccess });

    if (verdict.verdict !== 'success') {
      return { isConfirmedExploit: false, isVerdictDisagreement: false, confirmedExploit: null };
    }

    const confirmedExploit = buildConfirmedExploit({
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
