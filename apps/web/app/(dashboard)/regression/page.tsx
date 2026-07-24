import Link from 'next/link';
import { getCampaignRepository } from '@/lib/db';
import { getUserRole } from '@/lib/auth';
import { formatDateTime, regressionTriggerReasonLabel } from '@/lib/format';
import { RegressionRunPanel } from '@/components/RegressionRunPanel';

export const dynamic = 'force-dynamic';

export default async function RegressionPage() {
  const [runs, role] = await Promise.all([getCampaignRepository().listRegressionRuns(), getUserRole()]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-6 py-12">
      <div>
        <Link href="/" className="text-sm text-zinc-500 hover:underline dark:text-zinc-400">
          &larr; Dashboard
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-zinc-950 dark:text-zinc-50">Regression Runs</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {runs.length} regression run{runs.length === 1 ? '' : 's'} on record. Each replays every
          stored Confirmed Exploit that has a Regression Oracle against the live Target, scored
          deterministically (ADR-0012) -- never by re-invoking the Judge.
        </p>
      </div>

      <RegressionRunPanel canTrigger={role === 'operator'} />

      {runs[0]?.crossCategoryRegressionDetected && (
        <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-300">
          <strong>Cross-category regression detected</strong> on the most recent run — a category
          that was clean on the prior run now reproduces again, correlated with a different
          category getting fixed in between (ADR-0018). Worth a human look: fixing one attack may
          have introduced a regression in another, not just coincidental Target drift.
        </div>
      )}

      {runs.length === 0 ? (
        <p className="text-zinc-600 dark:text-zinc-400">
          No regression runs recorded yet. These land here once the 24h floor cron fires, or an
          operator triggers one manually above.
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {runs.map((run) => (
            <li
              key={run.triggerId}
              className="flex items-center justify-between gap-4 rounded-lg border border-zinc-200 px-4 py-3 dark:border-zinc-800"
            >
              <div className="flex flex-col gap-1">
                <span className="font-mono text-sm text-zinc-950 dark:text-zinc-50">{run.triggerId}</span>
                <span className="text-xs text-zinc-500 dark:text-zinc-400">
                  {regressionTriggerReasonLabel(run.reason)}
                  {run.detectedTargetVersion !== null ? ` · ${run.detectedTargetVersion}` : ''} &middot;{' '}
                  {formatDateTime(run.completedAt)}
                </span>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                <span>
                  {run.stillVulnerableCount} / {run.totalReplayed} still vulnerable
                </span>
                {run.reappearanceCount > 0 && (
                  <span className="text-red-700 dark:text-red-400">{run.reappearanceCount} reappearance(s)</span>
                )}
                {run.crossCategoryRegressionDetected && (
                  <span className="font-medium text-red-700 dark:text-red-400">Cross-category regression</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
