export type Severity = "critical" | "high" | "medium" | "low" | "info";

export interface Dependency {
  name: string;
  version: string;      // exact resolved version from the lockfile
  direct: boolean;      // true if declared in package.json
  path: string;         // e.g. "node_modules/express/node_modules/qs"
  dev?: boolean;        // true if only reachable through devDependencies
  requires?: string[];  // names of packages this one depends on
  license?: string;     // license from the lockfile entry, if present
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

export type UpdateType = "patch" | "minor" | "major";

export interface OutdatedPackage {
  name: string;
  installedVersion: string;
  latestVersion: string;
  updateType: UpdateType;
}

export interface DeprecatedPackage {
  name: string;
  version: string;
  message: string;   // the maintainer's deprecation notice
  direct: boolean;
  dev: boolean;
}

export type LicenseCategory = "permissive" | "weak-copyleft" | "strong-copyleft" | "unknown";

export interface LicenseEntry {
  name: string;
  version: string;
  license: string | null;  // null when no license is declared anywhere
  category: LicenseCategory;
  direct: boolean;
  dev: boolean;            // true if only reachable through devDependencies
}

export interface ScanResult {
  project: string;
  scannedAt: string;
  dependencies: Dependency[];
  findings: Finding[];
  outdated: OutdatedPackage[];
  deprecated: DeprecatedPackage[];
  licenses: LicenseEntry[];
}