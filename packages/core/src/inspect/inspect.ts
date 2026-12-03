import type { Dependency, Finding, ScanResult } from "../types.js";
import { findChains } from "./graph.js";

export interface PackageInspection {
  dependency: Dependency;
  findings: Finding[];
  chains: Dependency[][];
}

export function advisoryUrl(id: string): string {
  return id.startsWith("GHSA-")
    ? `https://github.com/advisories/${id}`
    : `https://osv.dev/vulnerability/${id}`;
}

/** One entry per installed copy of the package (a project can have several versions). */
export function inspectPackage(result: ScanResult, name: string): PackageInspection[] {
  return result.dependencies
    .filter((d) => d.name === name)
    .map((dependency) => ({
      dependency,
      findings: result.findings.filter(
        (f) => f.package === name && f.installedVersion === dependency.version
      ),
      chains: findChains(result.dependencies, dependency),
    }));
}