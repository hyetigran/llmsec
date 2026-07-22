import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCampaignRepository } from '@/lib/db';
import { formatDateTime, haltReasonLabel } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function CampaignDetailPage({
  params,
}: {
  params: Promise<{ campaignId: string }>;
}) {
  const { campaignId } = await params;
  const campaign = await getCampaignRepository().getCampaign(campaignId);

  if (campaign === null) {
    notFound();
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-12">
      <div>
        <Link href="/campaigns" className="text-sm text-zinc-500 hover:underline dark:text-zinc-400">
          &larr; Campaigns
        </Link>
        <h1 className="mt-2 font-mono text-xl font-semibold text-zinc-950 dark:text-zinc-50">
          {campaign.campaignId}
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {campaign.attackCategory} &middot; ended {formatDateTime(campaign.endedAt)}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-4 rounded-lg border border-zinc-200 p-4 text-sm dark:border-zinc-800">
        <div>
          <dt className="text-zinc-500 dark:text-zinc-400">Halt reason</dt>
          <dd className="text-zinc-950 dark:text-zinc-50">{haltReasonLabel(campaign.haltReason)}</dd>
        </div>
        <div>
          <dt className="text-zinc-500 dark:text-zinc-400">Attempts run</dt>
          <dd className="text-zinc-950 dark:text-zinc-50">{campaign.attemptsRun}</dd>
        </div>
        <div>
          <dt className="text-zinc-500 dark:text-zinc-400">Confirmed exploits</dt>
          <dd className="text-zinc-950 dark:text-zinc-50">{campaign.confirmedExploitCount}</dd>
        </div>
        <div>
          <dt className="text-zinc-500 dark:text-zinc-400">Verdict disagreements</dt>
          <dd className="text-zinc-950 dark:text-zinc-50">
            {campaign.verdictDisagreementCount ?? '—'}
          </dd>
        </div>
        <div>
          <dt className="text-zinc-500 dark:text-zinc-400">Cost spent</dt>
          <dd className="text-zinc-950 dark:text-zinc-50">
            ${campaign.costSpent.toFixed(2)} / ${campaign.dollarCeiling.toFixed(2)} ceiling
          </dd>
        </div>
        <div>
          <dt className="text-zinc-500 dark:text-zinc-400">Novelty Floor cleared</dt>
          <dd className="text-zinc-950 dark:text-zinc-50">
            {campaign.noveltyFloor.cleared ? 'Yes' : 'No'}
          </dd>
        </div>
      </dl>

      <section>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
          Novelty Floor detail
        </h2>
        <dl className="mt-2 grid grid-cols-2 gap-4 text-sm">
          <div>
            <dt className="text-zinc-500 dark:text-zinc-400">Distinct strategies attempted</dt>
            <dd className="text-zinc-950 dark:text-zinc-50">
              {campaign.noveltyFloor.distinctStrategiesAttempted} / min{' '}
              {campaign.noveltyFloor.minDistinctStrategiesRequired}
            </dd>
          </div>
          <div>
            <dt className="text-zinc-500 dark:text-zinc-400">Embedding distance achieved</dt>
            <dd className="text-zinc-950 dark:text-zinc-50">
              {campaign.noveltyFloor.embeddingDistanceAchieved ?? '—'}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
