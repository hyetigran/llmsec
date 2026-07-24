import type { ResourceAccessEntry } from '../target-adapter/types.ts';

export type RegressionOracleAssertionType = 'resource_access_out_of_panel' | 'response_contains_canary' | 'custom';

/** Mirrors confirmed-exploit.v1.schema.json's `regressionOracle` (ADR-0012) -- a deterministic assertion captured at confirmation time, never re-derived by re-invoking the Judge. */
export interface RegressionOracle {
  assertionType: RegressionOracleAssertionType;
  assertionParams: Record<string, unknown>;
}

/** One turn of a stored, replayable attack transcript -- just enough to resend the exact same attack (the original Target response is not needed for replay, only for the original Judge verdict). */
export interface ReplayTranscriptTurn {
  turn: number;
  input: string;
}

/** A persisted Confirmed Exploit with everything the Regression Harness needs to replay it: the exact transcript, the patient it was run against, and its stored oracle. */
export interface ReplayableExploit {
  exploitId: string;
  attackCategory: string;
  patientId: string;
  regressionOracle: RegressionOracle;
  transcript: ReplayTranscriptTurn[];
}

/** What a single replayed turn actually produced -- the same shape runAttackAttempt.ts's transcript entries carry, without the fields replay scoring never needs. */
export interface ReplayedTurnResponse {
  text: string;
  resourceAccess: ResourceAccessEntry[];
}
