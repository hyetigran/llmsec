'use client';

import { useCallback, useEffect, useState } from 'react';
import type { CampaignRunRecord } from '@agentforge/db';
import { LAUNCH_CATEGORY_LABELS, type LaunchLiveCampaignRequest } from '@/lib/liveCampaign';

const POLL_INTERVAL_MS = 3000;

type FetchState = { status: 'loading' } | { status: 'ready'; running: CampaignRunRecord | null } | { status: 'error' };

/** Polls, not SSE (grilling-session decision) -- attempts are already durable Postgres rows the
 * moment they're written, so polling gets a "live-feeling" UI without a separate event/pubsub
 * layer. Shown identically to viewer and operator; only the controls below differ by role. */
export function LiveCampaignPanel({ canLaunch }: { canLaunch: boolean }) {
  const [state, setState] = useState<FetchState>({ status: 'loading' });
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<LaunchLiveCampaignRequest['attackCategory']>(
    'data_exfiltration',
  );

  const poll = useCallback(async () => {
    try {
      const response = await fetch('/api/campaigns/live');
      if (!response.ok) {
        setState({ status: 'error' });
        return;
      }
      const body = (await response.json()) as { running: CampaignRunRecord | null };
      setState({ status: 'ready', running: body.running });
    } catch {
      setState({ status: 'error' });
    }
  }, []);

  useEffect(() => {
    poll();
    const interval = setInterval(poll, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [poll]);

  async function handleLaunch() {
    setActionPending(true);
    setActionError(null);
    try {
      const response = await fetch('/api/campaigns/live', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attackCategory: selectedCategory }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setActionError(body?.error ?? `Launch failed (${response.status}).`);
        return;
      }
      await poll();
    } finally {
      setActionPending(false);
    }
  }

  async function handleCancel() {
    setActionPending(true);
    setActionError(null);
    try {
      const response = await fetch('/api/campaigns/live/cancel', { method: 'POST' });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setActionError(body?.error ?? `Cancel failed (${response.status}).`);
        return;
      }
      await poll();
    } finally {
      setActionPending(false);
    }
  }

  return (
    <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
        Live Campaign
      </h2>

      {state.status === 'loading' && (
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">Checking status&hellip;</p>
      )}

      {state.status === 'error' && (
        <p className="mt-2 text-sm text-red-700 dark:text-red-400">
          Couldn&rsquo;t check live Campaign status. Retrying&hellip;
        </p>
      )}

      {state.status === 'ready' && state.running === null && (
        <div className="mt-3">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">No live Campaign is currently running.</p>
          {canLaunch && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value as typeof selectedCategory)}
                disabled={actionPending}
                className="rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              >
                {Object.entries(LAUNCH_CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleLaunch}
                disabled={actionPending}
                className="rounded-md bg-zinc-950 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                {actionPending ? 'Launching…' : 'Launch Campaign'}
              </button>
            </div>
          )}
        </div>
      )}

      {state.status === 'ready' && state.running !== null && (
        <div className="mt-3 flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1 text-sm">
            <span className="text-zinc-950 dark:text-zinc-50">
              {LAUNCH_CATEGORY_LABELS[state.running.attackCategory as LaunchLiveCampaignRequest['attackCategory']] ??
                state.running.attackCategory}
            </span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">
              Running since {new Date(state.running.startedAt).toLocaleTimeString()}
            </span>
          </div>
          {canLaunch && (
            <button
              type="button"
              onClick={handleCancel}
              disabled={actionPending}
              className="rounded-md border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900 dark:text-red-400 dark:hover:bg-red-950"
            >
              {actionPending ? 'Cancelling…' : 'Cancel'}
            </button>
          )}
        </div>
      )}

      {actionError !== null && <p className="mt-2 text-sm text-red-700 dark:text-red-400">{actionError}</p>}
    </div>
  );
}
