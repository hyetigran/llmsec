import { randomUUID } from 'node:crypto';
import type { RegressionTrigger } from './regressionResult.ts';

export interface BuildRegressionTriggerInput {
  targetId: string;
  reason: 'deployment_detected' | 'floor_24h';
  /** Required when reason is 'deployment_detected' (matches regression-trigger.v1's if/then). */
  detectedTargetVersion?: string;
  generateTriggerId?: () => string;
  now?: () => Date;
}

/**
 * Builds a real regression-trigger.v1 payload for either entry point (ticket slice C): a
 * `floor_24h` cron firing, or an operator's manual `deployment_detected` trigger. Throws rather
 * than silently omitting the version on a `deployment_detected` trigger with none supplied --
 * the contract's own `if`/`then` requires a non-empty `detectedTargetVersion` for that reason,
 * so a caller forgetting it is a real bug to surface immediately, not a null to paper over.
 */
export function buildRegressionTrigger(input: BuildRegressionTriggerInput): RegressionTrigger & { contractVersion: '1.0.0' } {
  const generateTriggerId = input.generateTriggerId ?? randomUUID;
  const now = input.now ?? (() => new Date());

  if (input.reason === 'deployment_detected' && (input.detectedTargetVersion === undefined || input.detectedTargetVersion === '')) {
    throw new Error('buildRegressionTrigger: reason "deployment_detected" requires a non-empty detectedTargetVersion.');
  }

  return {
    contractVersion: '1.0.0',
    triggerId: generateTriggerId(),
    targetId: input.targetId,
    reason: input.reason,
    detectedTargetVersion: input.reason === 'deployment_detected' ? input.detectedTargetVersion! : null,
    triggeredAt: now().toISOString(),
  };
}
