import type { Finding, Severity } from "../types.js";
import type { FailOn, IgnoreRule } from "../config/config.js";

const ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];

export interface IgnoredFinding {
  finding: Finding;
  rule: IgnoreRule;
}

export interface PolicyResult {
  active: Finding[];
  ignored: IgnoredFinding[];
  expiredRules: IgnoreRule[]; // rules past their expiry date (their findings count again)
  unusedRules: IgnoreRule[];  // rules that matched nothing (probably fixed, safe to delete)
}

function isExpired(rule: IgnoreRule, now: Date): boolean {
  if (!rule.expires) return false;
  return now.getTime() > Date.parse(`${rule.expires}T23:59:59Z`);
}

export function applyIgnores(findings: Finding[], rules: IgnoreRule[], now = new Date()): PolicyResult {
  const active: Finding[] = [];
  const ignored: IgnoredFinding[] = [];
  const used = new Set<IgnoreRule>();

  for (const finding of findings) {
    const rule = rules.find((r) => r.id === finding.vulnerabilityId && !isExpired(r, now));
    if (rule) {
      ignored.push({ finding, rule });
      used.add(rule);
    } else {
      active.push(finding);
    }
  }

  return {
    active,
    ignored,
    expiredRules: rules.filter((r) => isExpired(r, now)),
    unusedRules: rules.filter((r) => !isExpired(r, now) && !used.has(r)),
  };
}

/** True if any finding is at or above the threshold severity. */
export function shouldFail(findings: Finding[], failOn: FailOn): boolean {
  if (failOn === "none") return false;
  const limit = ORDER.indexOf(failOn);
  return findings.some((f) => ORDER.indexOf(f.severity) <= limit);
}