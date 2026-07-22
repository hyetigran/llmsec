import { clerkMiddleware } from '@clerk/nextjs/server';

/**
 * Still required even though route protection itself now lives in each protected layout/page
 * (resource-based auth checks -- `createRouteMatcher` + middleware-level `auth.protect()` is
 * deprecated as of this @clerk/nextjs version: path-matching in middleware can diverge from how
 * Next.js actually resolves routes and leave a protected resource reachable). `clerkMiddleware()`
 * itself is still needed for Clerk to attach auth context to every request.
 */
export default clerkMiddleware();

/**
 * Excludes Workflow's internal `.well-known/workflow/*` endpoint (Phase 4) -- per Workflow's own
 * Next.js docs, letting a proxy/middleware handler intercept that path can corrupt its internal
 * request body (`[local world] Queue operation failed` / detached ArrayBuffer errors), especially
 * easy to hit in Next.js 16 where `proxy.ts` replaced `middleware.ts`.
 */
export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|\\.well-known/workflow/).*)'],
};
