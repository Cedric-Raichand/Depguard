import type { LicenseCategory } from "../types.js";

const CATEGORIES: LicenseCategory[] = ["permissive", "weak-copyleft", "strong-copyleft", "unknown"];
const RANK: Record<LicenseCategory, number> = {
  permissive: 0,
  "weak-copyleft": 1,
  "strong-copyleft": 2,
  unknown: 3,
};

const PERMISSIVE = new Set(
  [
    "MIT", "MIT-0", "ISC", "0BSD", "BSD-1-Clause", "BSD-2-Clause", "BSD-3-Clause", "BSD-4-Clause",
    "Apache-1.1", "Apache-2.0", "Unlicense", "CC0-1.0", "CC-BY-3.0", "CC-BY-4.0",
    "BlueOak-1.0.0", "Zlib", "Python-2.0", "PSF-2.0", "WTFPL", "X11",
  ].map((s) => s.toUpperCase())
);

/** Turns the different license formats found in manifests into one string, or null. */
export function normalizeLicense(raw: unknown): string | null {
  if (typeof raw === "string") return raw.trim() === "" ? null : raw.trim();
  if (Array.isArray(raw)) {
    const parts = raw.map(normalizeLicense).filter((p): p is string => p !== null);
    if (parts.length === 0) return null;
    return parts.length === 1 ? parts[0] : `(${parts.join(" OR ")})`;
  }
  if (typeof raw === "object" && raw !== null) {
    const type = (raw as { type?: unknown }).type;
    return typeof type === "string" && type.trim() !== "" ? type.trim() : null;
  }
  return null;
}

function classifyId(raw: string): LicenseCategory {
  const id = raw.trim().replace(/\+$/, "").toUpperCase();
  if (PERMISSIVE.has(id)) return "permissive";
  if (/^LGPL/.test(id)) return "weak-copyleft";
  if (/^(AGPL|GPL)/.test(id)) return "strong-copyleft";
  if (/^(MPL|EPL|CDDL|CPL)/.test(id)) return "weak-copyleft";
  return "unknown";
}

/**
 * Classifies an SPDX-style license expression.
 * OR: the licensee may pick, so the most permissive option counts.
 * AND: all apply, so the most restrictive counts.
 * "X WITH exception" is classified as X (conservative).
 */
export function classifyLicense(expression: string | null): LicenseCategory {
  if (!expression || expression.trim() === "" || expression.length > 500) return "unknown";

  const tokens = expression.match(/\(|\)|[^\s()]+/g) ?? [];
  let pos = 0;
  const isOp = (token: string | undefined, op: string) => token !== undefined && token.toUpperCase() === op;

  function parseOr(): number {
    let rank = parseAnd();
    while (isOp(tokens[pos], "OR")) {
      pos++;
      rank = Math.min(rank, parseAnd());
    }
    return rank;
  }

  function parseAnd(): number {
    let rank = parseAtom();
    while (isOp(tokens[pos], "AND")) {
      pos++;
      rank = Math.max(rank, parseAtom());
    }
    return rank;
  }

  function parseAtom(): number {
    const token = tokens[pos++];
    if (token === undefined || token === ")") return RANK.unknown;
    if (token === "(") {
      const rank = parseOr();
      if (tokens[pos] === ")") pos++;
      return rank;
    }
    const rank = RANK[classifyId(token)];
    if (isOp(tokens[pos], "WITH")) pos += 2; // skip the exception id
    return rank;
  }

  const rank = parseOr();
  if (pos < tokens.length) return "unknown"; // leftovers, e.g. "SEE LICENSE IN LICENSE.md"
  return CATEGORIES[rank];
}