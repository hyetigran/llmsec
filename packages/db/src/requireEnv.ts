/**
 * Deliberately duplicated from packages/core/src/shared/requireEnv.ts rather than imported --
 * packages/db must not depend on packages/core (apps/web depends on packages/db for read paths
 * without pulling in the whole four-agent library), and this is a two-line seam, not a real
 * abstraction worth a shared package of its own.
 */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}
