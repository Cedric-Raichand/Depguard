import type { Dependency } from "../types.js";
import type { UpgradeAdvice } from "./summariseUpgrades.js";

export interface FixSuggestion {
  package: string;
  from: string;
  to: string;
  kind: "direct" | "transitive";
  command: string;
  note: string;
}

export function suggestFixes(advice: UpgradeAdvice[], deps: Dependency[]): FixSuggestion[] {
  const suggestions: FixSuggestion[] = [];

  for (const a of advice) {
    if (!a.upgradeTo) continue;

    const isDirect = deps.some(
      (d) => d.name === a.package && d.version === a.installedVersion && d.direct
    );

    if (isDirect) {
      suggestions.push({
        package: a.package,
        from: a.installedVersion,
        to: a.upgradeTo,
        kind: "direct",
        command: `npm install ${a.package}@${a.upgradeTo}`,
        note: a.majorJump
          ? "Major upgrade: read the release notes and test before merging."
          : "Run your tests afterwards.",
      });
    } else {
      suggestions.push({
        package: a.package,
        from: a.installedVersion,
        to: a.upgradeTo,
        kind: "transitive",
        command: `npm update ${a.package}`,
        note: `Pulled in by another package. After updating, run "npm ls ${a.package}" to check the version. If it did not change, update the parent package that requires it.`,
      });
    }
  }
  return suggestions;
}