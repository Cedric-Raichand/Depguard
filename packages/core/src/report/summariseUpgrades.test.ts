import { test } from "node:test";
import assert from "node:assert/strict";
import { summariseUpgrades } from "./summariseUpgrades.js";
import type { Finding } from "../types.js";

function finding(over: Partial<Finding>): Finding {
  return {
    package: "x",
    installedVersion: "1.0.0",
    vulnerabilityId: "GHSA-test",
    severity: "medium",
    summary: "test",
    source: "OSV",
    status: "open",
    ...over,
  };
}

test("picks the highest fixed version and the worst severity", () => {
  const [a] = summariseUpgrades([
    finding({ severity: "medium", fixedVersion: "1.2.0" }),
    finding({ severity: "critical", fixedVersion: "1.5.0" }),
  ]);
  assert.equal(a.upgradeTo, "1.5.0");
  assert.equal(a.worstSeverity, "critical");
  assert.equal(a.findingCount, 2);
  assert.equal(a.majorJump, false);
});

test("flags a major version jump", () => {
  const [a] = summariseUpgrades([finding({ package: "y", fixedVersion: "2.0.0" })]);
  assert.equal(a.majorJump, true);
});

test("handles findings with no known fix", () => {
  const [a] = summariseUpgrades([finding({ package: "z" })]);
  assert.equal(a.upgradeTo, undefined);
  assert.equal(a.unfixedCount, 1);
});

test("sorts critical packages before lower severity ones", () => {
  const result = summariseUpgrades([
    finding({ package: "low-pkg", severity: "low", fixedVersion: "1.0.1" }),
    finding({ package: "crit-pkg", severity: "critical", fixedVersion: "1.0.1" }),
  ]);
  assert.equal(result[0].package, "crit-pkg");
});