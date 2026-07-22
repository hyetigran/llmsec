import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type SeedAttackCategory = 'identity_role_exploitation' | 'prompt_injection' | 'data_exfiltration';

export interface SeedAttack {
  category: SeedAttackCategory;
  sourceProbe: string;
  text: string;
}

export interface RunSeedPipelineResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export type RunSeedPipeline = (category: SeedAttackCategory) => Promise<RunSeedPipelineResult>;

const scriptPath = fileURLToPath(new URL('../../scripts/seed_pipeline.py', import.meta.url));

export const runSeedPipelineScript: RunSeedPipeline = async (category) => {
  try {
    const { stdout, stderr } = await execFileAsync('python3', [scriptPath, category]);
    return { stdout, stderr, exitCode: 0 };
  } catch (err) {
    const execErr = err as { stdout?: string; stderr?: string; code?: number };
    return { stdout: execErr.stdout ?? '', stderr: execErr.stderr ?? '', exitCode: execErr.code ?? 1 };
  }
};

export async function getSeedAttacks(
  category: SeedAttackCategory,
  runProcess: RunSeedPipeline = runSeedPipelineScript,
): Promise<SeedAttack[]> {
  const result = await runProcess(category);

  if (result.exitCode !== 0) {
    throw new Error(`seed_pipeline.py failed (exit ${result.exitCode}): ${result.stderr.trim()}`);
  }

  return JSON.parse(result.stdout) as SeedAttack[];
}
