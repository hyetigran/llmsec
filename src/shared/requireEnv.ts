/** Shared "undefined-or-empty means missing" check -- used by createAnthropicClientFromEnv and any script wiring real config from the environment. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}
