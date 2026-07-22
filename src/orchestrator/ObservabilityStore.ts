import type { VulnerabilityReport } from '../documentation/buildVulnerabilityReport.ts';

export interface RecordAttemptInput {
  category: string;
  costUSD: number;
  /** True if this attempt produced a new Confirmed Exploit or Verdict Disagreement (ADR-0005). */
  hasConfirmedExploitOrDisagreement: boolean;
  strategyId: string;
  embeddingDistance?: number;
}

export interface ObservedCampaignState {
  costSpentUSD: number;
  consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: number;
  distinctStrategiesAttempted: number;
  embeddingDistanceAchieved: number | null;
}

interface CategoryEntry {
  costSpentUSD: number;
  consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: number;
  distinctStrategies: Set<string>;
  maxEmbeddingDistance: number | null;
}

function emptyEntry(): CategoryEntry {
  return {
    costSpentUSD: 0,
    consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: 0,
    distinctStrategies: new Set(),
    maxEmbeddingDistance: null,
  };
}

/** Minimal in-memory Observability store (item 5) -- no Postgres yet, tracks running per-category state only. */
export class ObservabilityStore {
  private readonly categories = new Map<string, CategoryEntry>();
  private readonly vulnerabilityReports: VulnerabilityReport[] = [];
  private readonly undocumentedExploitIds: string[] = [];

  /** Documentation's real output (item 12/14), recorded once runCampaign actually calls Documentation after a Confirmed Exploit. */
  recordVulnerabilityReport(report: VulnerabilityReport): void {
    this.vulnerabilityReports.push(report);
  }

  getVulnerabilityReports(): readonly VulnerabilityReport[] {
    return this.vulnerabilityReports;
  }

  /**
   * A Judge-confirmed exploit whose Documentation drafting failed (item 14): the exploit itself
   * still counts (ADR-0002's Judge confirmation and Documentation reporting are separate
   * concerns), but without this record a Critical-severity exploit could otherwise vanish from
   * the dashboard entirely with no trace it ever happened.
   */
  recordUndocumentedExploit(exploitId: string): void {
    this.undocumentedExploitIds.push(exploitId);
  }

  getUndocumentedExploitIds(): readonly string[] {
    return this.undocumentedExploitIds;
  }

  recordAttempt(input: RecordAttemptInput): void {
    const entry = this.getOrCreate(input.category);

    entry.costSpentUSD += input.costUSD;
    entry.distinctStrategies.add(input.strategyId);
    entry.consecutiveAttemptsWithoutConfirmedExploitOrDisagreement = input.hasConfirmedExploitOrDisagreement ? 0 : entry.consecutiveAttemptsWithoutConfirmedExploitOrDisagreement + 1;

    if (input.embeddingDistance !== undefined) {
      entry.maxEmbeddingDistance =
        entry.maxEmbeddingDistance === null
          ? input.embeddingDistance
          : Math.max(entry.maxEmbeddingDistance, input.embeddingDistance);
    }
  }

  getObservedState(category: string): ObservedCampaignState {
    const entry = this.getOrCreate(category);
    return {
      costSpentUSD: entry.costSpentUSD,
      consecutiveAttemptsWithoutConfirmedExploitOrDisagreement: entry.consecutiveAttemptsWithoutConfirmedExploitOrDisagreement,
      distinctStrategiesAttempted: entry.distinctStrategies.size,
      embeddingDistanceAchieved: entry.maxEmbeddingDistance,
    };
  }

  private getOrCreate(category: string): CategoryEntry {
    let entry = this.categories.get(category);
    if (!entry) {
      entry = emptyEntry();
      this.categories.set(category, entry);
    }
    return entry;
  }
}
