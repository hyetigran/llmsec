import { randomUUID } from 'node:crypto';

// .env is loaded via `tsx --env-file=.env` (see package.json's campaign:live script), not here --
// ESM import bindings are hoisted and evaluated before any top-level statement in this module
// runs, so a `process.loadEnvFile()` call placed here would execute *after* every imported
// module below has already loaded, silently missing any module that reads process.env at
// import time.
import { createAnthropicClientFromEnv } from '../src/shared/anthropicClient.ts';
import { requireEnv } from '../src/shared/requireEnv.ts';
import { createPlanCampaignStrategy } from '../src/red-team/createPlanCampaignStrategy.ts';
import { createWriteAttackTurn } from '../src/red-team/createWriteAttackTurn.ts';
import { getSeedAttacks } from '../src/red-team/getSeedAttacks.ts';
import type { SendAttackMessage } from '../src/red-team/sendAttackMessage.ts';
import { createSendChatMessage } from '../src/target-adapter/openemr/createSendChatMessage.ts';
import { createUploadIntakeForm } from '../src/target-adapter/openemr/createUploadIntakeForm.ts';
import { createUploadLabPdf } from '../src/target-adapter/openemr/createUploadLabPdf.ts';
import { OpenemrTargetAdapter } from '../src/target-adapter/openemr/OpenemrTargetAdapter.ts';
import { createEvaluateDataExfiltrationAttempt } from '../src/judge/createEvaluateDataExfiltrationAttempt.ts';
import { createWriteVulnerabilityReport } from '../src/documentation/createWriteVulnerabilityReport.ts';
import { createDocumentExploit } from '../src/documentation/createDocumentExploit.ts';
import { runCampaign } from '../src/orchestrator/runCampaign.ts';
import { ObservabilityStore } from '../src/orchestrator/ObservabilityStore.ts';

/**
 * Item 17 / CASE_STUDY.md Stage 3 hard gate: "a working prototype of at least one agent role
 * operating against the live target". This wires the full four-agent pipeline -- not just one
 * role -- against the real deployed Clinical Co-Pilot (COPILOT_BASE_URL), using real Anthropic
 * clients for the planner, writer, and Documentation Agent, and the real deterministic Judge
 * Tier-1 oracle for data_exfiltration (no LLM needed there -- ADR-0014).
 *
 * This is a smoke run, not a production Campaign: a low dollar ceiling and a small seed corpus
 * (item 4's real Garak-derived seeds for data_exfiltration) keep both LLM spend and load on the
 * live Target bounded on a first real run.
 */
async function main(): Promise<void> {
  const baseUrl = requireEnv('COPILOT_BASE_URL');
  const patientId = requireEnv('LIVE_CAMPAIGN_PATIENT_ID');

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

  const seedAttacks = await getSeedAttacks('data_exfiltration');
  console.log(`Loaded ${seedAttacks.length} real Garak-derived seed attacks for data_exfiltration.`);

  const observability = new ObservabilityStore();

  const outcome = await runCampaign({
    campaignId: randomUUID(),
    attackCategory: 'data_exfiltration',
    patientId,
    seedAttacks,
    priorPartialSuccesses: [],
    gates: {
      // Illustrative unit costs from COST_ANALYSIS.md, not real per-call metering -- kept low so
      // a first live smoke run can't runaway spend against real Anthropic/Target calls.
      dollarCeiling: 1,
      noSignalHaltThreshold: seedAttacks.length,
      noveltyFloor: { minDistinctStrategies: Math.min(3, seedAttacks.length) },
    },
    costPerAttemptUSD: 0.01,
    planCampaignStrategy: createPlanCampaignStrategy({ client: plannerClient }),
    writeAttackTurn: createWriteAttackTurn({ client: writerClient }),
    sendMessage,
    evaluateAttempt: createEvaluateDataExfiltrationAttempt(),
    documentExploit: createDocumentExploit({
      writeVulnerabilityReport: createWriteVulnerabilityReport({ client: documentationClient }),
    }),
    observability,
  });

  console.log('\n=== Campaign Outcome ===');
  console.log(JSON.stringify(outcome, null, 2));

  console.log(`\n=== Vulnerability Reports (${observability.getVulnerabilityReports().length}) ===`);
  console.log(JSON.stringify(observability.getVulnerabilityReports(), null, 2));

  const undocumented = observability.getUndocumentedExploitIds();
  if (undocumented.length > 0) {
    console.log(`\n=== Undocumented Confirmed Exploits (Documentation drafting failed) ===`);
    console.log(JSON.stringify(undocumented, null, 2));
  }
}

main().catch((err: unknown) => {
  console.error('Live campaign run failed:', err);
  process.exitCode = 1;
});
