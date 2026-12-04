import semver from "semver";
import type { Dependency, OutdatedPackage } from "../types.js";
import type { UpgradeAdvice } from "./summariseUpgrades.js";
import { findChains } from "../inspect/graph.js";

export interface PackageSpec {
  name: string;
  version: string;
}

export interface FixSuggestion {
  package: string;
  from: string;
  to: string;
  kind: "direct" | "transitive";
  command?: string;        // absent when no command can fix it yet
  installs?: PackageSpec[]; // what "depguard fix" would install, absent when manual
  note: string;
}

export function suggestFixes(
  advice: UpgradeAdvice[],
  deps: Dependency[],
  outdated: OutdatedPackage[] = []
): FixSuggestion[] {
  const suggestions: FixSuggestion[] = [];

  for (const a of advice) {
    if (!a.upgradeTo) continue;

    const installed = deps.filter((d) => d.name === a.package && d.version === a.installedVersion);
    const isDirect = installed.some((d) => d.direct);

    if (isDirect) {
      // Prefer the newest release of the same major version when it also fixes the issue.
      const latest = outdated.find((o) => o.name === a.package);
      const useLatest =
        latest !== undefined &&
        semver.valid(latest.latestVersion) !== null &&
        semver.valid(a.installedVersion) !== null &&
        semver.major(latest.latestVersion) === semver.major(a.installedVersion) &&
        semver.gte(latest.latestVersion, a.upgradeTo);
      const target = useLatest ? latest!.latestVersion : a.upgradeTo;

      suggestions.push({
        package: a.package,
        from: a.installedVersion,
        to: target,
        kind: "direct",
        command: `npm install ${a.package}@${target}`,
        installs: [{ name: a.package, version: target }],
        note: a.majorJump
          ? "Major upgrade: read the release notes and test before merging."
          : "Run your tests afterwards.",
      });
      continue;
    }

    // Transitive: find which direct dependencies pull it in.
    const chains = installed.flatMap((d) => findChains(deps, d));
    const parents = [...new Set(chains.map((c) => c[0].name))];

    if (parents.length === 0) {
      // Parent unknown (for example an optional or peer dependency).
      suggestions.push({
        package: a.package,
        from: a.installedVersion,
        to: a.upgradeTo,
        kind: "transitive",
        command: `npm update ${a.package}`,
        note: `Pulled in by another package. After updating, run "npm ls ${a.package}" to check the version.`,
      });
      continue;
    }

    const updatable = outdated.filter((o) => parents.includes(o.name));
    const stuck = parents.filter((p) => !updatable.some((o) => o.name === p));

    if (updatable.length > 0) {
      const installs = updatable.map((o) => ({ name: o.name, version: o.latestVersion }));
      let note = `Pulled in by ${parents.join(", ")}. A newer release of ${updatable.map((o) => o.name).join(", ")} exists; after updating, run "npm ls ${a.package}" to check the version.`;
      if (stuck.length > 0) {
        note += ` No newer release of ${stuck.join(", ")} yet.`;
      }
      suggestions.push({
        package: a.package,
        from: a.installedVersion,
        to: a.upgradeTo,
        kind: "transitive",
        command: `npm install ${installs.map((i) => `${i.name}@${i.version}`).join(" ")}`,
        installs,
        note,
      });
    } else {
      suggestions.push({
        package: a.package,
        from: a.installedVersion,
        to: a.upgradeTo,
        kind: "transitive",
        note: `Pulled in by ${parents.join(", ")}. No newer release of ${parents.length === 1 ? "it" : "them"} is available, so updating will not help yet. Options: wait for a release that bumps ${a.package}, or add an npm "overrides" entry and test carefully.`,
      });
    }
  }
  return suggestions;
}