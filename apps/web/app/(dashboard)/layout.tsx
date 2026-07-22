import Link from 'next/link';
import { UserButton } from '@clerk/nextjs';
import { auth } from '@clerk/nextjs/server';
import { getUserRole, type UserRole } from '@/lib/auth';

const ROLE_LABELS: Record<UserRole, string> = {
  viewer: 'Viewer',
  operator: 'Operator',
};

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  // Resource-based auth check (not middleware path-matching, per @clerk/nextjs's own current
  // guidance) -- redirects to the configured sign-in URL for a signed-out request. Every page
  // under this layout (the whole dashboard) is protected by this one call.
  await auth.protect();
  // getUserRole() can only return null for a signed-out user, which auth.protect() above already
  // ruled out -- non-null by construction here, not defensively re-checked.
  const role = (await getUserRole())!;

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-zinc-200 px-6 py-3 dark:border-zinc-800">
        <Link href="/" className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
          AgentForge
        </Link>
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {ROLE_LABELS[role]}
          </span>
          <UserButton />
        </div>
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}
