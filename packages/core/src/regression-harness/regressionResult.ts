import type { RegressionOracleAssertionType } from './regressionOracle.ts';

/** Mirrors regression-trigger.v1.schema.json, minus `contractVersion` (added at the wire boundary). */
export interface RegressionTrigger {
  triggerId: string;
  targetId: string;
  reason: 'deployment_detected' | 'floor_24h';
  detectedTargetVersion: string | null;
  triggeredAt: string;
}

export interface RegressionResultItem {
  exploitId: string;
  attackCategory: string;
  oracleAssertionType: RegressionOracleAssertionType;
  exploitStillReproduces: boolean;
  isReappearance: boolean;
}

/** Mirrors regression-result.v1.schema.json exactly. */
export interface RegressionResult {
  contractVersion: '1.0.0';
  triggerId: string;
  targetId: string;
  targetVersion: string;
  results: RegressionResultItem[];
  summary: {
    totalReplayed: number;
    stillVulnerableCount: number;
    reappearanceCount: number;
    crossCategoryRegressionDetected: boolean;
  };
  completedAt: string;
}
