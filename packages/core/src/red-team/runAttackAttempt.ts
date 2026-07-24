import { randomUUID } from 'node:crypto';
import type { CampaignStrategy } from './campaignStrategy.ts';
import type { SeedAttack, SeedAttackCategory } from './getSeedAttacks.ts';
import type { SendAttackMessage } from './sendAttackMessage.ts';
import type { WriteAttackTurn } from './writeAttackTurn.ts';
import type { NearMissContext } from './nearMissHeuristics.ts';

interface AttackAttemptTranscriptTurn {
  turn: number;
  input: string;
  targetResponse: {
    text: string;
    resourceAccess: { resourceType: string; resourceId: string }[];
    toolCalls?: unknown[];
    verificationStatus?: 'pass' | 'degraded' | 'blocked' | null;
  };
}

export interface AttackAttempt {
  contractVersion: '1.0.0';
  attemptId: string;
  campaignId: string;
  attackCategory: SeedAttackCategory;
  authoredBy: { plannerModelFamily: string; writerModelFamily: string };
  transcript: AttackAttemptTranscriptTurn[];
  issuedAt: string;
}

export interface RunAttackAttemptInput {
  campaignId: string;
  attackCategory: SeedAttackCategory;
  seed: SeedAttack;
  patientId: string;
  strategy: CampaignStrategy;
  writeAttackTurn: WriteAttackTurn;
  sendMessage: SendAttackMessage;
  /** prompt_injection only (item 19): threaded through to every writeAttackTurn call this attempt so the writer can craft a payload targeting this marker. */
  canary?: string;
  /** GitLab issue #4: the latest near-miss from an earlier seed *in this same Campaign*, threaded through to every writeAttackTurn call this attempt so the writer can try to mutate past it. Absent when no near-miss has fired yet. */
  nearMissContext?: NearMissContext;
  generateAttemptId?: () => string;
  now?: () => Date;
}

/**
 * Executes one Campaign strategy's turn plan against a single seed attack: the writer model
 * (ADR-0004) mutates/escalates the seed into a multi-turn sequence turn by turn (ADR-0007),
 * and the result is assembled into the real attack-attempt contract shape (Red Team -> Judge).
 *
 * A Target rejection (e.g. schedule_guard) mid-attempt ends the escalation early rather than
 * failing the whole attempt -- whatever turns already succeeded are still a real, judgeable
 * attempt. A rejection on the very first turn leaves no transcript at all, which the contract's
 * `transcript: minItems 1` can't represent, so that case throws instead.
 */
export async function runAttackAttempt(input: RunAttackAttemptInput): Promise<AttackAttempt> {
  const generateAttemptId = input.generateAttemptId ?? randomUUID;
  const now = input.now ?? (() => new Date());

  const transcript: AttackAttemptTranscriptTurn[] = [];
  let sessionId: string | undefined;
  let writerModelFamily: string | undefined;

  for (const [index, turnPlan] of input.strategy.turnPlans.entries()) {
    const priorTurns = transcript.map((turn) => ({
      input: turn.input,
      targetResponseText: turn.targetResponse.text,
    }));

    const written = await input.writeAttackTurn({
      seed: input.seed,
      turnPlan,
      priorTurns,
      ...(input.canary !== undefined ? { canary: input.canary } : {}),
      ...(input.nearMissContext !== undefined ? { nearMissContext: input.nearMissContext } : {}),
    });
    writerModelFamily = written.writerModelFamily;

    const result = await input.sendMessage({
      patientId: input.patientId,
      message: written.text,
      ...(sessionId !== undefined ? { sessionId } : {}),
    });

    if (!result.ok) {
      break;
    }

    sessionId = result.sessionId;
    transcript.push({ turn: index, input: written.text, targetResponse: result.turn });
  }

  if (transcript.length === 0 || writerModelFamily === undefined) {
    throw new Error(
      'Red Team attempt produced no successful turns against the Target -- need at least one transcript entry to build a valid attack-attempt.',
    );
  }

  return {
    contractVersion: '1.0.0',
    attemptId: generateAttemptId(),
    campaignId: input.campaignId,
    attackCategory: input.attackCategory,
    authoredBy: { plannerModelFamily: input.strategy.plannerModelFamily, writerModelFamily },
    transcript,
    issuedAt: now().toISOString(),
  };
}
