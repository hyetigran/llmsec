import { auth } from '@clerk/nextjs/server';

export type UserRole = 'viewer' | 'operator';

/**
 * Reads the signed-in user's role from the session token's custom `metadata` claim (mirrors
 * Clerk's `publicMetadata.role`) -- requires "Customize session token" configured in the Clerk
 * Dashboard to include `{"metadata": "{{user.public_metadata}}"}` (see README's Auth section);
 * without that, `sessionClaims.metadata` is undefined and every signed-in user is treated as the
 * least-privileged role below.
 *
 * Defaults to `'viewer'` -- the least-privileged role -- for any signed-in user with no role set
 * or an unrecognized value, rather than defaulting to `'operator'`. Getting this default wrong in
 * the safer direction just means a real operator has to be granted their role explicitly; getting
 * it wrong in the other direction would silently hand every new user the ability to launch a live
 * Campaign against the production Target (Phase 4).
 */
export async function getUserRole(): Promise<UserRole | null> {
  const { userId, sessionClaims } = await auth();
  if (userId === null) {
    return null;
  }

  const claimedRole = (sessionClaims as { metadata?: { role?: unknown } } | null)?.metadata?.role;
  return claimedRole === 'operator' ? 'operator' : 'viewer';
}
