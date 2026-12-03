import { test } from "node:test";
import assert from "node:assert/strict";
import { applyIgnores, shouldFail } from "./policy.js";
import type { Finding } from "../types.js";
import type { IgnoreRule } from "../config/config.js";

const finding = (over: Partial<Finding>): Finding => ({
  package: "x",
  installedVersion: "1.0.0",
  vulnerabilityId: "GHSA-aaaa",
  severity: "medium",
  summary: "test",
  source: "OSV",
  status: "open",
  ...over,
});

const NOW = new Date("2026-12-03T12:00:00Z");

test("ignores a finding whose advisory id has an active rule", () => {
  const rules: IgnoreRule[] = [{ id: "GHSA-aaaa", reason: "not reachable", expires: "2027-03-01" }];
  const r = applyIgnores([finding({}), finding({ vulnerabilityId: "GHSA-bbbb" })], rules, NOW);
  assert.equal(r.active.length, 1);
  assert.equal(r.active[0].vulnerabilityId, "GHSA-bbbb");
  assert.equal(r.ignored.length, 1);
});

test("an expired rule stops ignoring and is reported", () => {
  const rules: IgnoreRule[] = [{ id: "GHSA-aaaa", reason: "temporary", expires: "2026-11-01" }];
  const r = applyIgnores([finding({})], rules, NOW);
  assert.equal(r.active.length, 1);
  assert.equal(r.ignored.length, 0);
  assert.equal(r.expiredRules.length, 1);
});

test("a rule that matches nothing is reported as unused", () => {
  const rules: IgnoreRule[] = [{ id: "GHSA-zzzz", reason: "old" }];
  const r = applyIgnores([finding({})], rules, NOW);
  assert.equal(r.unusedRules.length, 1);
});

test("shouldFail respects the severity threshold", () => {
  assert.equal(shouldFail([finding({ severity: "medium" })], "high"), false);
  assert.equal(shouldFail([finding({ severity: "high" })], "high"), true);
  assert.equal(shouldFail([finding({ severity: "critical" })], "high"), true);
  assert.equal(shouldFail([finding({ severity: "low" })], "low"), true);
});

test("failOn none never fails", () => {
  assert.equal(shouldFail([finding({ severity: "critical" })], "none"), false);
});