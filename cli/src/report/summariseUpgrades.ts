import semver from "semver";
import type { Finding, Severity } from "../types.js";

export const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];

export interface UpgradeAdvice {
  package: string;
  installedVersion: string;
  findingCount: number;
  worstSeverity: Severity;
  upgradeTo?: string;
  majorJump: boolean;
  unfixedCount: number; // findings with no known fix
}

export function summariseUpgrades(findings: Finding[]): UpgradeAdvice[] {
  const groups = new Map<string, Finding[]>();
  for (const f of findings) {
    const key = `${f.package}@${f.installedVersion}`;
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }

  const advice: UpgradeAdvice[] = [];
  for (const list of groups.values()) {
    const { package: name, installedVersion } = list[0];
    const fixes = list.flatMap((f) => (f.fixedVersion ? [f.fixedVersion] : []));
    const upgradeTo = fixes.sort(semver.rcompare)[0];
    const worst = list
      .map((f) => SEVERITY_ORDER.indexOf(f.severity))
      .reduce((a, b) => Math.min(a, b));

    advice.push({
      package: name,
      installedVersion,
      findingCount: list.length,
      worstSeverity: SEVERITY_ORDER[worst],
      upgradeTo,
      majorJump: upgradeTo ? semver.major(upgradeTo) > semver.major(installedVersion) : false,
      unfixedCount: list.filter((f) => !f.fixedVersion).length,
    });
  }

  return advice.sort(
    (a, b) =>
      SEVERITY_ORDER.indexOf(a.worstSeverity) - SEVERITY_ORDER.indexOf(b.worstSeverity) ||
      b.findingCount - a.findingCount
  );
}