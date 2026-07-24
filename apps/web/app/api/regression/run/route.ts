import { z } from 'zod';
import { requireOperator } from '@/lib/auth';
import { isProductionEnvironment } from '@/lib/env';
import { triggerRegressionRun } from '@/lib/regressionHarness';

/**
 * Same production-only gate as the live-Campaign trigger (`api/campaigns/live`) -- a regression
 * run sends real traffic to the deployed Target for every replayed exploit, no exception for
 * preview/local testing.
 */
function requireProduction(): Response | null {
  if (!isProductionEnvironment()) {
    return Response.json(
      { error: 'Regression runs can only be triggered from the production deployment.' },
      { status: 403 },
    );
  }
  return null;
}

/**
 * Vercel Cron's `floor_24h` trigger (ADR/ticket slice C). Vercel signs cron requests with
 * `Authorization: Bearer $CRON_SECRET` when `CRON_SECRET` is set -- see vercel.json's `crons`
 * entry for this route's schedule. GET, not POST, because that's what Vercel Cron sends.
 */
export async function GET(request: Request) {
  const productionCheck = requireProduction();
  if (productionCheck !== null) {
    return productionCheck;
  }

  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret === undefined || cronSecret === '') {
    return Response.json({ error: 'CRON_SECRET is not configured.' }, { status: 500 });
  }
  if (request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const result = await triggerRegressionRun({ reason: 'floor_24h' });
  return Response.json({ triggerId: result.triggerId, summary: result.summary });
}

/** Deliberately just `{ detectedTargetVersion }` -- everything else (which exploits, which Target) stays server-side, same locked-down-request-body decision the live-Campaign launch endpoint already made. */
const TriggerRegressionRunRequestSchema = z.object({
  detectedTargetVersion: z.string().min(1),
});

/**
 * An operator's manual `deployment_detected` trigger (ticket slice C: "start with manual
 * operator trigger + version string if Target has no version endpoint" -- it doesn't yet).
 */
export async function POST(request: Request) {
  const operatorCheck = await requireOperator();
  if (!operatorCheck.ok) {
    return Response.json({ error: 'Forbidden' }, { status: operatorCheck.status });
  }

  const productionCheck = requireProduction();
  if (productionCheck !== null) {
    return productionCheck;
  }

  const parsed = TriggerRegressionRunRequestSchema.safeParse(await request.json());
  if (!parsed.success) {
    return Response.json({ error: 'Invalid request', issues: parsed.error.issues }, { status: 400 });
  }

  const result = await triggerRegressionRun({
    reason: 'deployment_detected',
    detectedTargetVersion: parsed.data.detectedTargetVersion,
  });
  return Response.json({ triggerId: result.triggerId, summary: result.summary });
}
