import { clerkMiddleware } from '@clerk/nextjs/server';

/**
 * Still required even though route protection itself now lives in each protected layout/page
 * (resource-based auth checks -- `createRouteMatcher` + middleware-level `auth.protect()` is
 * deprecated as of this @clerk/nextjs version: path-matching in middleware can diverge from how
 * Next.js actually resolves routes and leave a protected resource reachable). `clerkMiddleware()`
 * itself is still needed for Clerk to attach auth context to every request.
 */
export default clerkMiddleware();
