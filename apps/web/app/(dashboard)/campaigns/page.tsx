import Link from 'next/link';
import { getCampaignRepository } from '@/lib/db';
import { getUserRole } from '@/lib/auth';
import { formatDateTime, haltReasonLabel } from '@/lib/format';
import { LiveCampaignPanel } from '@/components/LiveCampaignPanel';

export const dynamic = 'force-dynamic';

export default async function CampaignsPage() {
  const [campaigns, role] = await Promise.all([getCampaignRepository().listCampaigns(), getUserRole()]);
  const sorted = [...campaigns].sort((a, b) => b.endedAt.localeCompare(a.endedAt));

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-6 py-12">
      <div>
        <Link href="/" className="text-sm text-zinc-500 hover:underline dark:text-zinc-400">
          &larr; Dashboard
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-zinc-950 dark:text-zinc-50">Campaigns</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {sorted.length} Campaign{sorted.length === 1 ? '' : 's'} on record.
        </p>
      </div>

      <LiveCampaignPanel canLaunch={role === 'operator'} />

      {sorted.length === 0 ? (
        <p className="text-zinc-600 dark:text-zinc-400">
          No Campaigns recorded yet. These land here once a live Campaign run is wired to write
          its outcome to Postgres (Phase 4 of the full-stack conversion).
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {sorted.map((campaign) => (
            <li key={campaign.campaignId}>
              <Link
                href={`/campaigns/${campaign.campaignId}`}
                className="flex items-center justify-between gap-4 rounded-lg border border-zinc-200 px-4 py-3 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
              >
                <div className="flex flex-col gap-1">
                  <span className="font-mono text-sm text-zinc-950 dark:text-zinc-50">
                    {campaign.campaignId}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    {campaign.attackCategory} &middot; {formatDateTime(campaign.endedAt)}
                  </span>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                  <span>{haltReasonLabel(campaign.haltReason)}</span>
                  <span>{campaign.confirmedExploitCount} confirmed exploit(s)</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
