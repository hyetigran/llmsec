/**
 * Real live campaigns only ever run from the production deployment -- never a preview deployment
 * or local dev, per the grilling-session decision (a preview build spins up per-PR and shouldn't
 * hold the ability to spend real Anthropic/Target-hitting budget). Vercel sets `VERCEL_ENV`
 * itself at runtime ('production' | 'preview' | 'development'); this is never true locally or in
 * a preview build, which is the intended, safe default -- not a bug to work around.
 */
export function isProductionEnvironment(): boolean {
  return process.env.VERCEL_ENV === 'production';
}
