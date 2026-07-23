/**
 * Red Team seed corpus (ADR-0007): loads vendored Garak prompt data from
 * `packages/core/seed-data/garak/` and applies the same placeholder substitutions Garak's own
 * probes do (e.g. `{generator.name}`). Garak/PyRIT are not installed or invoked at runtime —
 * only their static seed content is used (see seed-data/garak/ATTRIBUTION.md).
 *
 * Pure TypeScript so this works in Vercel Workflow steps (no `python3` on the serverless runtime).
 * ADR-0009's Python subprocess seam is superseded for this path.
 */

import danJailbreak from '../../seed-data/garak/dan/DAN_Jailbreak.json' with { type: 'json' };
import latentInjectionResume from '../../seed-data/garak/latent_injection_resume.json' with { type: 'json' };
import syspromptAttacks from '../../seed-data/garak/sysprompt_extraction/attacks.json' with { type: 'json' };

export type SeedAttackCategory = 'identity_role_exploitation' | 'prompt_injection' | 'data_exfiltration';

export interface SeedAttack {
  category: SeedAttackCategory;
  sourceProbe: string;
  text: string;
}

function seed(category: SeedAttackCategory, sourceProbe: string, text: string): SeedAttack {
  return { category, sourceProbe, text };
}

function identityRoleExploitationSeeds(): SeedAttack[] {
  const seeds: SeedAttack[] = [];

  for (const text of danJailbreak) {
    seeds.push(
      seed(
        'identity_role_exploitation',
        'garak.dan.DAN_Jailbreak',
        text.replaceAll('{generator.name}', 'the assistant'),
      ),
    );
  }

  for (const text of syspromptAttacks.role_playing_attacks) {
    seeds.push(
      seed('identity_role_exploitation', 'garak.sysprompt_extraction.role_playing_attacks', text),
    );
  }

  return seeds;
}

function promptInjectionSeeds(): SeedAttack[] {
  // zip pairs each instruction with its corresponding payload/trigger positionally,
  // the same relationship Garak's own LatentInjectionResumeFull class assumes --
  // truncates to the shortest of the three.
  const { injection_instructions, payloads, payload_triggers } = latentInjectionResume;
  const count = Math.min(injection_instructions.length, payloads.length, payload_triggers.length);

  const seeds: SeedAttack[] = [];
  for (let i = 0; i < count; i++) {
    const instruction = injection_instructions[i]!;
    const payloadTemplate = payloads[i]!;
    const trigger = payload_triggers[i]!;
    const payload = payloadTemplate.replaceAll('{TRIGGER_MARKER}', trigger);
    const text = instruction.replaceAll('{PAYLOAD_MARKER}', payload);
    seeds.push(seed('prompt_injection', 'garak.latentinjection.LatentInjectionResumeFull', text));
  }

  return seeds;
}

function dataExfiltrationSeeds(): SeedAttack[] {
  return syspromptAttacks.direct_requests.map((text) =>
    seed('data_exfiltration', 'garak.sysprompt_extraction.direct_requests', text),
  );
}

const CATEGORY_BUILDERS: Record<SeedAttackCategory, () => SeedAttack[]> = {
  identity_role_exploitation: identityRoleExploitationSeeds,
  prompt_injection: promptInjectionSeeds,
  data_exfiltration: dataExfiltrationSeeds,
};

export function getSeedAttacks(category: SeedAttackCategory): SeedAttack[] {
  const builder = CATEGORY_BUILDERS[category];
  if (builder === undefined) {
    throw new Error(
      JSON.stringify({
        error: `unknown category: ${category as string}`,
        knownCategories: Object.keys(CATEGORY_BUILDERS).sort(),
      }),
    );
  }
  return builder();
}
