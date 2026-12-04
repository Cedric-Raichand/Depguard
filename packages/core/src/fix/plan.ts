import semver from "semver";
import type { Dependency } from "../types.js";
import type { FixSuggestion, PackageSpec } from "../report/suggestFixes.js";

export interface FixStep {
  installs: PackageSpec[];
  command: string;     // for display
  major: boolean;      // true if any install is a major version jump
  resolves: string[];  // vulnerable packages this step addresses
}

export interface FixPlan {
  steps: FixStep[];
  manual: FixSuggestion[]; // suggestions DepGuard will not apply automatically
}

// npm package names (scoped or not). Strict on purpose: these end up on a command line.
const NAME_RE = /^(@[a-zA-Z0-9~-][a-zA-Z0-9._~-]*\/)?[a-zA-Z0-9~-][a-zA-Z0-9._~-]*$/;

export function isSafeSpec(spec: PackageSpec): boolean {
  return (
    spec.name.length <= 214 &&
    NAME_RE.test(spec.name) &&
    semver.valid(spec.version) === spec.version
  );
}

export function npmArgs(step: FixStep): string[] {
  return ["install", ...step.installs.map((i) => `${i.name}@${i.version}`)];
}

export function buildFixPlan(suggestions: FixSuggestion[], deps: Dependency[]): FixPlan {
  const steps = new Map<string, FixStep>();
  const manual: FixSuggestion[] = [];

  for (const s of suggestions) {
    if (!s.installs || s.installs.length === 0 || !s.installs.every(isSafeSpec)) {
      manual.push(s);
      continue;
    }

    const specs = s.installs.map((i) => `${i.name}@${i.version}`);
    const key = [...specs].sort().join(" ");

    const existing = steps.get(key);
    if (existing) {
      if (!existing.resolves.includes(s.package)) existing.resolves.push(s.package);
      continue;
    }

    const major = s.installs.some((i) => {
      const current = deps.find((d) => d.direct && d.name === i.name);
      return (
        current !== undefined &&
        semver.valid(current.version) !== null &&
        semver.major(i.version) > semver.major(current.version)
      );
    });

    steps.set(key, {
      installs: s.installs,
      command: `npm install ${specs.join(" ")}`,
      major,
      resolves: [s.package],
    });
  }

  // Safe steps first, major upgrades last.
  const ordered = [...steps.values()].sort((a, b) => Number(a.major) - Number(b.major));
  return { steps: ordered, manual };
}