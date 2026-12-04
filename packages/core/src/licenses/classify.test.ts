import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyLicense, normalizeLicense } from "./classify.js";

test("classifies common permissive licenses", () => {
  assert.equal(classifyLicense("MIT"), "permissive");
  assert.equal(classifyLicense("apache-2.0"), "permissive");
  assert.equal(classifyLicense("(MIT OR Apache-2.0)"), "permissive");
});

test("uses the most permissive option for OR and the most restrictive for AND", () => {
  assert.equal(classifyLicense("(GPL-3.0-only OR MIT)"), "permissive");
  assert.equal(classifyLicense("MIT AND GPL-3.0-only"), "strong-copyleft");
});

test("classifies weak and strong copyleft licenses", () => {
  assert.equal(classifyLicense("LGPL-3.0-or-later"), "weak-copyleft");
  assert.equal(classifyLicense("MPL-2.0"), "weak-copyleft");
  assert.equal(classifyLicense("GPL-3.0-only"), "strong-copyleft");
  assert.equal(classifyLicense("AGPL-3.0-or-later"), "strong-copyleft");
});

test("treats missing, custom or unrecognised licenses as unknown", () => {
  assert.equal(classifyLicense(null), "unknown");
  assert.equal(classifyLicense(""), "unknown");
  assert.equal(classifyLicense("UNLICENSED"), "unknown");
  assert.equal(classifyLicense("SEE LICENSE IN LICENSE.md"), "unknown");
  assert.equal(classifyLicense("Some-Custom-License"), "unknown");
});

test("ignores WITH exceptions when classifying", () => {
  assert.equal(classifyLicense("Apache-2.0 WITH LLVM-exception"), "permissive");
});

test("normalizes the license field formats found in manifests", () => {
  assert.equal(normalizeLicense("  MIT "), "MIT");
  assert.equal(normalizeLicense({ type: "ISC" }), "ISC");
  assert.equal(normalizeLicense(["MIT", { type: "Apache-2.0" }]), "(MIT OR Apache-2.0)");
  assert.equal(normalizeLicense(undefined), null);
  assert.equal(normalizeLicense(42), null);
});