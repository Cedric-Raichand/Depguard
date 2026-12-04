import type { Dependency, DeprecatedPackage } from "../types.js";

const REGISTRY = "https://registry.npmjs.org/";

/** Reads the maintainer's deprecation notice from a registry version manifest. */
export function extractDeprecation(manifest: unknown): string | null {
  if (typeof manifest !== "object" || manifest === null) return null;
  const value = (manifest as { deprecated?: unknown }).deprecated;
  if (typeof value === "string" && value.trim() !== "") return value.trim();
  return null;
}

async function fetchDeprecation(name: string, version: string): Promise<string | null> {
  try {
    const res = await fetch(`${REGISTRY}${name.replace("/", "%2F")}/${encodeURIComponent(version)}`);
    if (!res.ok) return null;
    return extractDeprecation(await res.json());
  } catch {
    return null; // network or registry problem: skip this package rather than fail the scan
  }
}

export async function checkDeprecated(deps: Dependency[]): Promise<DeprecatedPackage[]> {
  // The same name@version can be installed in several places: check it once.
  const groups = new Map<string, Dependency[]>();
  for (const d of deps) {
    const key = `${d.name}@${d.version}`;
    groups.set(key, [...(groups.get(key) ?? []), d]);
  }

  const entries = [...groups.values()];
  const found: DeprecatedPackage[] = [];
  const batchSize = 20;

  for (let i = 0; i < entries.length; i += batchSize) {
    const batch = entries.slice(i, i + batchSize);
    const messages = await Promise.all(batch.map((g) => fetchDeprecation(g[0].name, g[0].version)));
    batch.forEach((group, idx) => {
      const message = messages[idx];
      if (!message) return;
      found.push({
        name: group[0].name,
        version: group[0].version,
        message,
        direct: group.some((d) => d.direct),
        dev: group.every((d) => d.dev === true),
      });
    });
  }

  return found.sort((a, b) => Number(b.direct) - Number(a.direct) || a.name.localeCompare(b.name));
}