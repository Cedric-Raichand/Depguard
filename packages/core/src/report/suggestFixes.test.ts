import { test } from "node:test";
import assert from "node:assert/strict";
import { suggestFixes } from "./suggestFixes.js";
import type { UpgradeAdvice } from "./summariseUpgrades.js";
import type { Dependency } from "../types.js";
import type { OutdatedPackage } from "../types.js";

const advice = (over: Partial<UpgradeAdvice>): UpgradeAdvice => ({
  package: "pkg",
  installedVersion: "1.0.0",
  findingCount: 1,
  worstSeverity: "high",
  upgradeTo: "1.1.0",
  majorJump: false,
  unfixedCount: 0,
  ...over,
});

const dep = (over: Partial<Dependency>): Dependency => ({
  name: "pkg",
  version: "1.0.0",
  direct: true,
  path: "node_modules/pkg",
  ...over,
});

test("direct dependency gets an npm install command", () => {
  const [s] = suggestFixes([advice({})], [dep({})]);
  assert.equal(s.kind, "direct");
  assert.equal(s.command, "npm install pkg@1.1.0");
});

test("transitive dependency gets an npm update command", () => {
  const [s] = suggestFixes([advice({})], [dep({ direct: false })]);
  assert.equal(s.kind, "transitive");
  assert.equal(s.command, "npm update pkg");
});

test("major jumps carry a breaking-change warning", () => {
  const [s] = suggestFixes([advice({ upgradeTo: "2.0.0", majorJump: true })], [dep({})]);
  assert.match(s.note, /Major upgrade/);
});

test("skips packages with no known fix", () => {
  const result = suggestFixes([advice({ upgradeTo: undefined })], [dep({})]);
  assert.equal(result.length, 0);
});

const chainDeps = (): Dependency[] => [
  { name: "tool", version: "1.0.0", direct: true, path: "node_modules/tool", requires: ["pkg"] },
  { name: "pkg", version: "1.0.0", direct: false, path: "node_modules/pkg" },
];

test("transitive fix suggests updating the parent when a newer release exists", () => {
  const outdated: OutdatedPackage[] = [
    { name: "tool", installedVersion: "1.0.0", latestVersion: "1.1.0", updateType: "minor" },
  ];
  const [s] = suggestFixes([advice({})], chainDeps(), outdated);
  assert.equal(s.kind, "transitive");
  assert.equal(s.command, "npm install tool@1.1.0");
});

test("transitive fix gives no command when the parent has no newer release", () => {
  const [s] = suggestFixes([advice({})], chainDeps(), []);
  assert.equal(s.command, undefined);
  assert.match(s.note, /overrides/);
});

test("fix suggestions carry the packages to install", () => {
  const direct = suggestFixes([advice({})], [dep({})]);
  assert.deepEqual(direct[0].installs, [{ name: "pkg", version: "1.1.0" }]);

  const outdated: OutdatedPackage[] = [
    { name: "tool", installedVersion: "1.0.0", latestVersion: "1.1.0", updateType: "minor" },
  ];
  const viaParent = suggestFixes([advice({})], chainDeps(), outdated);
  assert.deepEqual(viaParent[0].installs, [{ name: "tool", version: "1.1.0" }]);

  const stuck = suggestFixes([advice({})], chainDeps(), []);
  assert.equal(stuck[0].installs, undefined);
});

test("direct fix targets the latest release of the same major when it is newer", () => {
  const sameMajor: OutdatedPackage[] = [
    { name: "pkg", installedVersion: "1.0.0", latestVersion: "1.4.0", updateType: "minor" },
  ];
  const [a] = suggestFixes([advice({})], [dep({})], sameMajor);
  assert.equal(a.command, "npm install pkg@1.4.0");

  const nextMajor: OutdatedPackage[] = [
    { name: "pkg", installedVersion: "1.0.0", latestVersion: "2.0.0", updateType: "major" },
  ];
  const [b] = suggestFixes([advice({})], [dep({})], nextMajor);
  assert.equal(b.command, "npm install pkg@1.1.0");
});