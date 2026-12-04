import { test } from "node:test";
import assert from "node:assert/strict";
import { summariseLicenses } from "./summary.js";
import type { LicenseCategory, LicenseEntry } from "../types.js";

const entry = (
  name: string,
  license: string | null,
  category: LicenseCategory,
  over: Partial<LicenseEntry> = {}
): LicenseEntry => ({ name, version: "1.0.0", license, category, direct: false, dev: false, ...over });

test("counts licenses by name and by category", () => {
  const s = summariseLicenses([
    entry("a", "MIT", "permissive"),
    entry("b", "MIT", "permissive"),
    entry("c", "MIT", "permissive"),
    entry("d", "ISC", "permissive"),
    entry("e", "GPL-3.0-only", "strong-copyleft"),
  ]);
  assert.equal(s.total, 5);
  assert.equal(s.byCategory.permissive, 4);
  assert.equal(s.byCategory["strong-copyleft"], 1);
  assert.deepEqual(s.byLicense[0], { license: "MIT", count: 3, category: "permissive" });
});

test("flags strong copyleft and unknown licenses, strong copyleft first", () => {
  const s = summariseLicenses([
    entry("mystery", null, "unknown"),
    entry("viral", "GPL-3.0-only", "strong-copyleft"),
    entry("lib", "LGPL-3.0-only", "weak-copyleft"),
    entry("fine", "MIT", "permissive"),
  ]);
  assert.deepEqual(s.flagged.map((e) => e.name), ["viral", "mystery"]);
  assert.deepEqual(s.weak.map((e) => e.name), ["lib"]);
});

test("can limit the summary to production dependencies", () => {
  const entries = [
    entry("tool", "GPL-3.0-only", "strong-copyleft", { dev: true }),
    entry("app", "MIT", "permissive"),
  ];
  assert.equal(summariseLicenses(entries, false).flagged.length, 1);
  const prod = summariseLicenses(entries, true);
  assert.equal(prod.flagged.length, 0);
  assert.equal(prod.total, 1);
});