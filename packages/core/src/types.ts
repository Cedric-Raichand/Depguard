export type Severity = "critical" | "high" | "medium" | "low" | "info";

export interface Dependency {
  name: string;
  version: string;      // exact resolved version from the lockfile
  direct: boolean;      // true if declared in package.json
  path: string;         // e.g. "node_modules/express/node_modules/qs"
}

export interface Finding {
  package: string;
  installedVersion: string;
  vulnerabilityId: string;
  severity: Severity;
  summary: string;
  fixedVersion?: string;
  source: string;       // e.g. "OSV"
  status: "open" | "fixed";
}

export interface ScanResult {
  project: string;
  scannedAt: string;
  dependencies: Dependency[];
  findings: Finding[];
}