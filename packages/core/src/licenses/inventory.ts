import type { Dependency, LicenseEntry } from "../types.js";
import { classifyLicense, normalizeLicense } from "./classify.js";

const REGISTRY = "https://registry.npmjs.org/";

async function fetchLicense(name: string, version: string): Promise<string | null> {
  try {
    const res = await fetch(`${REGISTRY}${name.replace("/", "%2F")}/${encodeURIComponent(version)}`);
    if (!res.ok) return null;
    const manifest = (await res.json()) as { license?: unknown; licenses?: unknown };
    return normalizeLicense(manifest.license ?? manifest.licenses);
  } catch {
    return null; // network or registry problem: leave it unknown rather than fail
  }
}

/** One entry per installed name@version. Uses the lockfile license, asks the registry only when it is missing. */
export async function collectLicenses(deps: Dependency[]): Promise<LicenseEntry[]> {
  const groups = new Map<string, Dependency[]>();
  for (const d of deps) {
    const key = `${d.name}@${d.version}`;
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }

  const list = [...groups.values()];
  const licenses: (string | null)[] = list.map((g) => g.find((d) => d.license)?.license ?? null);

  const missing = licenses.flatMap((l, i) => (l === null ? [i] : []));
  const batchSize = 20;
  for (let i = 0; i < missing.length; i += batchSize) {
    const batch = missing.slice(i, i + batchSize);
    const found = await Promise.all(batch.map((idx) => fetchLicense(list[idx][0].name, list[idx][0].version)));
    batch.forEach((idx, j) => {
      licenses[idx] = found[j];
    });
  }

  return list
    .map((g, i): LicenseEntry => ({
      name: g[0].name,
      version: g[0].version,
      license: licenses[i],
      category: classifyLicense(licenses[i]),
      direct: g.some((d) => d.direct),
      dev: g.every((d) => d.dev === true),
    }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
}