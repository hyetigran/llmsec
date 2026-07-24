import { requireEnv } from '@agentforge/core/shared/requireEnv';
import { createSendChatMessage } from '@agentforge/core/target-adapter/openemr/createSendChatMessage';
import { createUploadIntakeForm } from '@agentforge/core/target-adapter/openemr/createUploadIntakeForm';
import { createUploadLabPdf } from '@agentforge/core/target-adapter/openemr/createUploadLabPdf';
import { OpenemrTargetAdapter } from '@agentforge/core/target-adapter/openemr/OpenemrTargetAdapter';
import type { SendAttackMessage } from '@agentforge/core/red-team/sendAttackMessage';

/**
 * The one place `apps/web` builds a real `SendAttackMessage` against the deployed Co-Pilot --
 * shared between the live-Campaign Workflow (`workflows/liveCampaign.ts`) and the Regression
 * Harness trigger (`lib/regressionHarness.ts`), which both need the identical real Target Adapter
 * wiring and had drifted into two copies before this extraction.
 */
export function createTargetSendMessage(): SendAttackMessage {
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
