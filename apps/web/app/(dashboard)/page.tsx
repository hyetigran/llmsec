import Link from 'next/link';
import { getCampaignRepository } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function DashboardHome() {
  const repository = getCampaignRepository();
  const [campaigns, vulnerabilityReports, regressionRuns] = await Promise.all([
    repository.listCampaigns(),
    repository.listVulnerabilityReports(),
    repository.listRegressionRuns(),
  ]);

  const openCriticalReports = vulnerabilityReports.filter(
    (r) => r.severity === 'critical' && r.approvalStatus !== 'rejected',
  ).length;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-6 py-12">
      <div>
        <h1 className="text-2xl font-semibold text-zinc-950 dark:text-zinc-50">llmsec</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Adversarial evaluation platform for the OpenEMR Clinical Co-Pilot.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <SummaryCard label="Campaigns recorded" value={campaigns.length} href="/campaigns" />
        <SummaryCard
          label="Vulnerability Reports"
          value={vulnerabilityReports.length}
          href="/vulnerability-reports"
        />
        <SummaryCard
          label="Open critical Vulnerability Reports"
          value={openCriticalReports}
          href="/vulnerability-reports"
        />
        <SummaryCard
          label="Still-vulnerable exploits (last run)"
          value={regressionRuns[0]?.stillVulnerableCount ?? 0}
          href="/regression"
        />
      </div>

      <nav className="flex flex-col gap-3 sm:flex-row">
        <Link
          href="/campaigns"
          className="flex-1 rounded-lg border border-zinc-200 px-5 py-4 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
        >
          <h2 className="font-medium text-zinc-950 dark:text-zinc-50">Campaigns &rarr;</h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Browse Campaign runs against the live Target and their outcomes.
          </p>
        </Link>
        <Link
          href="/vulnerability-reports"
          className="flex-1 rounded-lg border border-zinc-200 px-5 py-4 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
        >
          <h2 className="font-medium text-zinc-950 dark:text-zinc-50">Vulnerability Reports &rarr;</h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Vulnerability Reports from both the Documentation Agent and manual code review.
          </p>
        </Link>
        <Link
          href="/regression"
          className="flex-1 rounded-lg border border-zinc-200 px-5 py-4 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
        >
          <h2 className="font-medium text-zinc-950 dark:text-zinc-50">Regression Runs &rarr;</h2>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Replays stored exploits against the live Target, scored deterministically (ADR-0012).
          </p>
        </Link>
      </nav>
    </div>
  );
}

function SummaryCard({ label, value, href }: { label: string; value: number; href: string }) {
  return (
    <Link
      href={href}
      className="rounded-lg border border-zinc-200 px-4 py-3 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900"
    >
      <div className="text-2xl font-semibold text-zinc-950 dark:text-zinc-50">{value}</div>
      <div className="text-sm text-zinc-600 dark:text-zinc-400">{label}</div>
    </Link>
  );
}
