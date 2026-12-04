import type { LicenseCategory, LicenseEntry } from "../types.js";

export interface LicenseSummary {
  total: number;
  byCategory: Record<LicenseCategory, number>;
  byLicense: { license: string; count: number; category: LicenseCategory }[];
  flagged: LicenseEntry[]; // strong copyleft or unknown: needs a human look
  weak: LicenseEntry[];    // weak copyleft: usually fine, worth knowing about
}

export function summariseLicenses(entries: LicenseEntry[], prodOnly = false): LicenseSummary {
  const used = prodOnly ? entries.filter((e) => !e.dev) : entries;

  const byCategory: Record<LicenseCategory, number> = {
    permissive: 0,
    "weak-copyleft": 0,
    "strong-copyleft": 0,
    unknown: 0,
  };
  const counts = new Map<string, { count: number; category: LicenseCategory }>();

  for (const e of used) {
    byCategory[e.category]++;
    const key = e.license ?? "(none declared)";
    const existing = counts.get(key);
    if (existing) existing.count++;
    else counts.set(key, { count: 1, category: e.category });
  }

  const byLicense = [...counts]
    .map(([license, v]) => ({ license, ...v }))
    .sort((a, b) => b.count - a.count || a.license.localeCompare(b.license));

  const strongFirst = (e: LicenseEntry) => (e.category === "strong-copyleft" ? 0 : 1);
  const flagged = used
    .filter((e) => e.category === "strong-copyleft" || e.category === "unknown")
    .sort((a, b) => strongFirst(a) - strongFirst(b) || a.name.localeCompare(b.name));

  return {
    total: used.length,
    byCategory,
    byLicense,
    flagged,
    weak: used.filter((e) => e.category === "weak-copyleft"),
  };
}