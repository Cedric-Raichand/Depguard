import { parseProject } from "./parsers/packageLock.js";
import { queryOsv } from "./vulnerability/osv.js";
import { checkOutdated } from "./outdated/registry.js";
import type { ScanResult } from "./types.js";

export async function scanProject(dir: string): Promise<ScanResult> {
  const { name, dependencies } = await parseProject(dir);
  const [findings, outdated] = await Promise.all([
    queryOsv(dependencies),
    checkOutdated(dependencies),
  ]);
  return { project: name, scannedAt: new Date().toISOString(), dependencies, findings, outdated };
}