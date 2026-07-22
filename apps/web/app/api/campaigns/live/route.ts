import { auth } from '@clerk/nextjs/server';
import { start } from 'workflow/api';
import { getCampaignRepository } from '@/lib/db';
import { requireOperator } from '@/lib/auth';
import { isProductionEnvironment } from '@/lib/env';
import { LaunchLiveCampaignRequestSchema } from '@/lib/liveCampaign';
import { runLiveCampaignWorkflow } from '@/workflows/liveCampaign';

/** Viewer or operator -- anyone signed in can see whether a live Campaign is currently running,
 * only an operator can launch/cancel one (see POST below and cancel/route.ts). */
export async function GET() {
  const { userId } = await auth();
  if (userId === null) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const running = await getCampaignRepository().getRunningCampaignRun();
  return Response.json({ running });
}

export async function POST(request: Request) {
  const operatorCheck = await requireOperator();
  if (!operatorCheck.ok) {
    return Response.json({ error: 'Forbidden' }, { status: operatorCheck.status });
  }

  // Production-only, no exception for local/preview testing -- a live Campaign spends real
  // Anthropic budget and sends real traffic to the production Target (grilling-session decision).
  if (!isProductionEnvironment()) {
    return Response.json(
      { error: 'Live campaigns can only be launched from the production deployment.' },
      { status: 403 },
    );
  }

  const parsed = LaunchLiveCampaignRequestSchema.safeParse(await request.json());
  if (!parsed.success) {
    return Response.json({ error: 'Invalid request', issues: parsed.error.issues }, { status: 400 });
  }

  const repo = getCampaignRepository();

  // Cheap pre-check to avoid spawning an unnecessary Workflow run in the common case; the real,
  // race-proof guarantee is the atomic single-flight index createCampaignRun below enforces.
  if ((await repo.getRunningCampaignRun()) !== null) {
    return Response.json({ error: 'A live Campaign is already running.' }, { status: 409 });
  }

  const run = await start(runLiveCampaignWorkflow, [parsed.data.attackCategory]);

  const created = await repo.createCampaignRun({
    workflowRunId: run.runId,
    attackCategory: parsed.data.attackCategory,
    launchedByUserId: operatorCheck.userId,
  });

  if (!created.ok) {
    // Lost the single-flight race to a concurrent launch request that recorded its row first --
    // the workflow run we just started must not be left running unsupervised.
    await run.cancel();
    return Response.json({ error: 'A live Campaign is already running.' }, { status: 409 });
  }

  return Response.json({ runId: run.runId }, { status: 202 });
}
