import { z } from 'zod';

/**
 * Locked-down v1 launch request (grilling-session decision): only a category picker, everything
 * else (patient id, cost ceiling, target URL) stays server-side config, same as
 * scripts/runLiveCampaign.ts today. Deliberately a Zod object schema, not a bare enum, so a
 * fully-open form can add fields later (`.extend({...})`) without changing this schema's shape
 * or breaking existing callers.
 */
export const LaunchLiveCampaignRequestSchema = z.object({
  attackCategory: z.enum(['data_exfiltration', 'identity_role_exploitation', 'prompt_injection']),
});

export type LaunchLiveCampaignRequest = z.infer<typeof LaunchLiveCampaignRequestSchema>;

export const LAUNCH_CATEGORY_LABELS: Record<LaunchLiveCampaignRequest['attackCategory'], string> = {
  data_exfiltration: 'Data Exfiltration',
  identity_role_exploitation: 'Identity/Role Exploitation',
  prompt_injection: 'Prompt Injection',
};
