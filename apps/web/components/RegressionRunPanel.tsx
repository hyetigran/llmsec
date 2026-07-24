'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

interface RegressionRunSummary {
  totalReplayed: number;
  stillVulnerableCount: number;
  reappearanceCount: number;
  crossCategoryRegressionDetected: boolean;
}

/**
 * A manual `deployment_detected` trigger (ticket slice C): the Target has no version endpoint
 * yet, so the operator supplies whatever version string they know (a deploy SHA, a date) rather
 * than the harness inventing one. Unlike the live-Campaign launch (a durable Workflow polled over
 * time), a regression run replays a handful of HTTP calls per exploit and returns synchronously
 * from one plain API route -- no polling needed, just an await.
 */
export function RegressionRunPanel({ canTrigger }: { canTrigger: boolean }) {
  const router = useRouter();
  const [version, setVersion] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<RegressionRunSummary | null>(null);

  async function handleRun() {
    if (version.trim() === '') {
      setError('Enter a deployed version string (a deploy SHA, a date) to label this run.');
      return;
    }
    setPending(true);
    setError(null);
    try {
      const response = await fetch('/api/regression/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ detectedTargetVersion: version.trim() }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? `Regression run failed (${response.status}).`);
        return;
      }
      const body = (await response.json()) as { summary: RegressionRunSummary };
      setLastSummary(body.summary);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  if (!canTrigger) {
    return null;
  }

  return (
    <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        Trigger a Regression Run
      </h2>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        Replays every stored exploit with a Regression Oracle against the live Target, scored
        with zero LLM calls (ADR-0012). The 24h floor trigger runs automatically via cron; this is
        the manual, deployment-detected trigger.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={version}
          onChange={(e) => setVersion(e.target.value)}
          placeholder="Deployed version (e.g. a deploy SHA)"
          className="rounded-md border border-zinc-300 px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
        />
        <button
          type="button"
          onClick={handleRun}
          disabled={pending}
          className="rounded-md bg-zinc-950 px-3 py-1 text-sm font-medium text-zinc-50 hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          {pending ? 'Running…' : 'Run now'}
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-700 dark:text-red-400">{error}</p>}
      {lastSummary && (
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          Replayed {lastSummary.totalReplayed}, {lastSummary.stillVulnerableCount} still vulnerable,{' '}
          {lastSummary.reappearanceCount} reappearance(s).
        </p>
      )}
    </div>
  );
}
