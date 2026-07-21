import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import addFormatsImport from 'ajv-formats';
import type { FormatsPlugin } from 'ajv-formats';

// ajv-formats' .d.ts declares `export default`, but under NodeNext + a CJS package with
// no "type" field, tsc resolves the default import as the whole (non-callable) module
// namespace instead. The value at runtime is the plugin function (verified: tsx runs it
// fine) — this cast only corrects tsc's static type, not runtime behavior.
const addFormats = addFormatsImport as unknown as FormatsPlugin;

export type ContractName =
  | 'campaign-assignment'
  | 'attack-attempt'
  | 'confirmed-exploit'
  | 'vulnerability-report'
  | 'campaign-outcome'
  | 'regression-trigger'
  | 'regression-result'
  | 'error';

export type ValidationResult =
  | { valid: true }
  | { valid: false; errors: string[] };

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);

const contractsDir = fileURLToPath(new URL('../../contracts/', import.meta.url));
const validators = new Map<ContractName, ValidateFunction>();

function getValidator(name: ContractName): ValidateFunction {
  const cached = validators.get(name);
  if (cached) {
    return cached;
  }
  const schemaPath = `${contractsDir}${name}.v1.schema.json`;
  const schema = JSON.parse(readFileSync(schemaPath, 'utf-8'));
  const validate = ajv.compile(schema);
  validators.set(name, validate);
  return validate;
}

export function validateContract(name: ContractName, payload: unknown): ValidationResult {
  const validate = getValidator(name);
  const valid = validate(payload);
  if (valid) {
    return { valid: true };
  }
  const errors = (validate.errors ?? []).map(
    (err) => `${err.instancePath || '(root)'} ${err.message ?? 'invalid'}`,
  );
  return { valid: false, errors };
}
