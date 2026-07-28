import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import type { HardwareProfile } from "../types.js";

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Ajv = require("ajv") as typeof import("ajv").default;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const addFormats = require("ajv-formats") as typeof import("ajv-formats").default;

type ValidateFn = (data: unknown) => boolean;

let compiledValidator: ValidateFn | null = null;

function getValidator(schemaPath: string): ValidateFn {
  if (compiledValidator) return compiledValidator;
  const schema = JSON.parse(fs.readFileSync(schemaPath, "utf8")) as Record<string, unknown>;
  delete schema.$schema;
  const ajv = new Ajv({ allErrors: true, strict: false });
  addFormats(ajv);
  compiledValidator = ajv.compile(schema) as ValidateFn;
  return compiledValidator;
}

export function loadProfiles(profilesDir: string, schemaPath?: string): HardwareProfile[] {
  const schema =
    schemaPath ?? path.join(path.dirname(profilesDir), "profiles.schema.json");
  const validate = getValidator(schema);
  const files = fs.readdirSync(profilesDir).filter((f) => f.endsWith(".json"));
  const profiles: HardwareProfile[] = [];
  for (const file of files) {
    const raw = JSON.parse(fs.readFileSync(path.join(profilesDir, file), "utf8"));
    if (!validate(raw)) {
      throw new Error(`Invalid profile ${file}`);
    }
    profiles.push(raw as HardwareProfile);
  }
  return profiles;
}
