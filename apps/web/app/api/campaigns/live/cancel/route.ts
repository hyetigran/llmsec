import { getRun } from 'workflow/api';
import { getCampaignRepository } from '@/lib/db';
import { requireOperator } from '@/lib/auth';

/**
 * Cancels whatever live Campaign is currently running -- takes no runId, since the single-flight
 * guarantee means there is at most one to cancel. `run.cancel()` stops the Workflow run from
 * proceeding to further steps; it can't retroactively abort an already-in-flight HTTP/Anthropic
 * call inside the currently-executing step (packages/core's runCampaign wasn't designed with
 * mid-execution cancellation in mind, and building that is out of this phase's scope -- "wrap
 * don't touch"). The `campaign_runs` row is marked `'cancelled'` here, directly, rather than
 * waiting for the workflow to somehow observe its own cancellation -- it generally can't.
 */
export async function POST() {
  const operatorCheck = await requireOperator();
  if (!operatorCheck.ok) {
    return Response.json({ error: 'Forbidden' }, { status: operatorCheck.status });
  }

  const repository = getCampaignRepository();
  const running = await repository.getRunningCampaignRun();
  if (running === null) {
    return Response.json({ error: 'No live Campaign is currently running.' }, { status: 404 });
  }

  await getRun(running.workflowRunId).cancel();
  await repository.cancelCampaignRun(running.workflowRunId);

  return Response.json({ ok: true });
}
