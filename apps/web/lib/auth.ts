import { auth } from '@clerk/nextjs/server';

export type UserRole = 'viewer' | 'operator';

/**
 * Defaults to `'viewer'` -- the least-privileged role -- for any signed-in user with no role set
 * or an unrecognized value, rather than defaulting to `'operator'`. Getting this default wrong in
 * the safer direction just means a real operator has to be granted their role explicitly; getting
 * it wrong in the other direction would silently hand every new user the ability to launch a live
 * Campaign against the production Target (Phase 4).
 */
function roleFromSessionClaims(sessionClaims: unknown): UserRole {
  const claimedRole = (sessionClaims as { metadata?: { role?: unknown } } | null)?.metadata?.role;
  return claimedRole === 'operator' ? 'operator' : 'viewer';
}

/**
 * Reads the signed-in user's role from the session token's custom `metadata` claim (mirrors
 * Clerk's `publicMetadata.role`) -- requires "Customize session token" configured in the Clerk
 * Dashboard to include `{"metadata": "{{user.public_metadata}}"}` (see README's Auth section);
 * without that, `sessionClaims.metadata` is undefined and every signed-in user is treated as the
 * least-privileged role (see `roleFromSessionClaims`).
 */
export async function getUserRole(): Promise<UserRole | null> {
  const { userId, sessionClaims } = await auth();
  if (userId === null) {
    return null;
  }
  return roleFromSessionClaims(sessionClaims);
}

export type RequireOperatorResult = { ok: true; userId: string } | { ok: false; status: 401 | 403 };

/**
 * For API routes gating an operator-only action (launching/cancelling a live Campaign): returns
 * the caller's userId on success, or the specific HTTP status the route should respond with
 * (401 signed-out, 403 signed-in but not an operator) -- a route maps this directly to a
 * `Response`, rather than every call site re-deriving the right status from a thrown error.
 */
export async function requireOperator(): Promise<RequireOperatorResult> {
  const { userId, sessionClaims } = await auth();
  if (userId === null) {
    return { ok: false, status: 401 };
  }
  if (roleFromSessionClaims(sessionClaims) !== 'operator') {
    return { ok: false, status: 403 };
  }
  return { ok: true, userId };
}
