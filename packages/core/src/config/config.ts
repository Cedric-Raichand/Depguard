import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Severity } from "../types.js";

export type FailOn = Severity | "none";

export interface IgnoreRule {
  id: string;        // advisory id, e.g. GHSA-xxxx
  reason: string;    // why this was accepted
  expires?: string;  // YYYY-MM-DD, after which the finding counts again
}

export interface DepGuardConfig {
  failOn: FailOn;
  ignore: IgnoreRule[];
}

export const CONFIG_FILE = ".depguardrc.json";
export const FAIL_ON_VALUES: FailOn[] = ["critical", "high", "medium", "low", "info", "none"];
export const DEFAULT_CONFIG: DepGuardConfig = { failOn: "low", ignore: [] };

export function isFailOn(value: unknown): value is FailOn {
  return typeof value === "string" && (FAIL_ON_VALUES as string[]).includes(value);
}

export function parseConfig(raw: unknown): DepGuardConfig {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`${CONFIG_FILE} must contain a JSON object.`);
  }
  const obj = raw as Record<string, unknown>;

  const failOn = obj.failOn ?? DEFAULT_CONFIG.failOn;
  if (!isFailOn(failOn)) {
    throw new Error(`${CONFIG_FILE}: "failOn" must be one of ${FAIL_ON_VALUES.join(", ")}.`);
  }

  const ignoreRaw = obj.ignore ?? [];
  if (!Array.isArray(ignoreRaw)) {
    throw new Error(`${CONFIG_FILE}: "ignore" must be a list.`);
  }

  const ignore = ignoreRaw.map((entry, i): IgnoreRule => {
    const where = `${CONFIG_FILE}: ignore[${i}]`;
    if (typeof entry !== "object" || entry === null) {
      throw new Error(`${where} must be an object.`);
    }
    const r = entry as Record<string, unknown>;
    if (typeof r.id !== "string" || r.id.trim() === "") {
      throw new Error(`${where} needs an "id" (the advisory id).`);
    }
    if (typeof r.reason !== "string" || r.reason.trim() === "") {
      throw new Error(`${where} needs a "reason" explaining why it is accepted.`);
    }
    if (r.expires !== undefined) {
      const valid =
        typeof r.expires === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(r.expires) &&
        !Number.isNaN(Date.parse(`${r.expires}T00:00:00Z`));
      if (!valid) throw new Error(`${where}: "expires" must be a date like 2027-03-01.`);
    }
    return { id: r.id, reason: r.reason, expires: r.expires as string | undefined };
  });

  return { failOn, ignore };
}

/** Reads .depguardrc.json from dir. Returns defaults if the file does not exist. */
export async function loadConfig(dir: string): Promise<DepGuardConfig> {
  let text: string;
  try {
    text = await readFile(join(dir, CONFIG_FILE), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return { failOn: DEFAULT_CONFIG.failOn, ignore: [] };
    }
    throw err;
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`${CONFIG_FILE} is not valid JSON.`);
  }
  return parseConfig(json);
}