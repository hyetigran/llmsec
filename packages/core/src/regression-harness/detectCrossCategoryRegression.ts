import type { RegressionResultItem } from './regressionResult.ts';

/**
 * Correlation heuristic, not causality (issue #2 slice D, ADR-0018): a category counts as a
 * cross-category regression only if it was demonstrably clean on the immediately-prior
 * regression run (every exploit in it scored `exploitStillReproduces: false` -- real evidence,
 * not just "wasn't tested that run") and now has at least one reproducing exploit, *and* a
 * *different* category transitioned the opposite way in the same window (was vulnerable, is now
 * clean). This is the ticket's own example ("category B newly reproduces after category A went
 * from still-vulnerable -> fixed on the previous run") turned into a deterministic rule -- it
 * flags a coincidence worth a human's attention, it does not claim the fix in A caused the
 * regression in B.
 */
function summarizeByCategory(results: RegressionResultItem[]): Map<string, boolean> {
  const stillVulnerableByCategory = new Map<string, boolean>();
  for (const result of results) {
    const alreadyVulnerable = stillVulnerableByCategory.get(result.attackCategory) ?? false;
    stillVulnerableByCategory.set(result.attackCategory, alreadyVulnerable || result.exploitStillReproduces);
  }
  return stillVulnerableByCategory;
}

/**
 * `priorResults` is the immediately-preceding regression run's `results` array, or `null` if this
 * is the first regression run ever (nothing to correlate against, so this always returns `false`
 * for a first run -- there is no prior state to detect a transition from).
 */
export function detectCrossCategoryRegression(
  priorResults: RegressionResultItem[] | null,
  currentResults: RegressionResultItem[],
): boolean {
  if (priorResults === null) {
    return false;
  }

  const prior = summarizeByCategory(priorResults);
  const current = summarizeByCategory(currentResults);

  const newlyRegressedCategories = [...current.entries()]
    .filter(([category, stillVulnerable]) => stillVulnerable && prior.get(category) === false)
    .map(([category]) => category);

  if (newlyRegressedCategories.length === 0) {
    return false;
  }

  const recentlyFixedCategories = [...prior.entries()]
    .filter(([category, wasVulnerable]) => wasVulnerable && current.get(category) === false)
    .map(([category]) => category);

  return newlyRegressedCategories.some((regressed) => recentlyFixedCategories.some((fixed) => fixed !== regressed));
}
