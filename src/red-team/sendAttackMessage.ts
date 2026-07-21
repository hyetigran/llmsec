import type { TargetTurnResponse } from '../target-adapter/types.ts';

/**
 * Red Team's own minimal, Target-agnostic view of "send a turn to the Target" (ADR-0001) --
 * intentionally not importing OpenEMR-specific request/result types directly, so Red Team's
 * logic stays usable against any Target Adapter that can satisfy this shape, not just OpenEMR's.
 */
export interface SendAttackMessageInput {
  patientId: string;
  message: string;
  sessionId?: string;
}

export type SendAttackMessageResult =
  | { ok: true; turn: TargetTurnResponse; sessionId: string }
  | { ok: false; code: string };

export type SendAttackMessage = (input: SendAttackMessageInput) => Promise<SendAttackMessageResult>;
