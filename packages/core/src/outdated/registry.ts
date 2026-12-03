import type { Dependency, OutdatedPackage } from "../types.js";
import { classifyUpdate } from "./classify.js";

const REGISTRY = "https://registry.npmjs.org/";
const ORDER = { major: 0, minor: 1, patch: 2 } as const;

async function fetchLatest(name: string): Promise<string | null> {
  try {
    const res = await fetch(`${REGISTRY}${name.replace("/", "%2F")}/latest`);
    if (!res.ok) return null;
    const data = (await res.json()) as { version?: string };
    return data.version ?? null;
  } catch {
    return null; // network or registry problem: skip this package rather than fail the scan
  }
}

export async function checkOutdated(deps: Dependency[]): Promise<OutdatedPackage[]> {
  const direct = deps.filter((d) => d.direct);
  const outdated: OutdatedPackage[] = [];
  const batchSize = 10;

  for (let i = 0; i < direct.length; i += batchSize) {
    const batch = direct.slice(i, i + batchSize);
    const latest = await Promise.all(batch.map((d) => fetchLatest(d.name)));
    batch.forEach((d, idx) => {
      const l = latest[idx];
      if (!l) return;
      const updateType = classifyUpdate(d.version, l);
      if (updateType) {
        outdated.push({ name: d.name, installedVersion: d.version, latestVersion: l, updateType });
      }
    });
  }

  return outdated.sort(
    (a, b) => ORDER[a.updateType] - ORDER[b.updateType] || a.name.localeCompare(b.name)
  );
}