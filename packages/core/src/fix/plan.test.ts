import { test } from "node:test";
import assert from "node:assert/strict";
import { buildFixPlan, isSafeSpec, npmArgs } from "./plan.js";
import type { FixSuggestion } from "../report/suggestFixes.js";
import type { Dependency } from "../types.js";

const suggestion = (over: Partial<FixSuggestion>): FixSuggestion => ({
  package: "pkg",
  from: "1.0.0",
  to: "1.1.0",
  kind: "direct",
  command: "npm install pkg@1.1.0",
  installs: [{ name: "pkg", version: "1.1.0" }],
  note: "note",
  ...over,
});

const deps: Dependency[] = [
  { name: "pkg", version: "1.0.0", direct: true, path: "node_modules/pkg" },
  { name: "tool", version: "1.0.0", direct: true, path: "node_modules/tool" },
];

test("turns a direct fix into an install step", () => {
  const plan = buildFixPlan([suggestion({})], deps);
  assert.equal(plan.steps.length, 1);
  assert.equal(plan.steps[0].command, "npm install pkg@1.1.0");
  assert.equal(plan.steps[0].major, false);
  assert.deepEqual(npmArgs(plan.steps[0]), ["install", "pkg@1.1.0"]);
});

test("flags a major version jump", () => {
  const plan = buildFixPlan([suggestion({ installs: [{ name: "pkg", version: "2.0.0" }] })], deps);
  assert.equal(plan.steps[0].major, true);
});

test("merges suggestions that need the same install", () => {
  const installs = [{ name: "tool", version: "1.1.0" }];
  const plan = buildFixPlan(
    [
      suggestion({ package: "a", kind: "transitive", installs }),
      suggestion({ package: "b", kind: "transitive", installs }),
    ],
    deps
  );
  assert.equal(plan.steps.length, 1);
  assert.deepEqual(plan.steps[0].resolves, ["a", "b"]);
});

test("puts suggestions without installs under manual action", () => {
  const plan = buildFixPlan([suggestion({ installs: undefined, command: undefined })], deps);
  assert.equal(plan.steps.length, 0);
  assert.equal(plan.manual.length, 1);
});

test("rejects unsafe package names and versions", () => {
  assert.equal(isSafeSpec({ name: "evil&calc", version: "1.0.0" }), false);
  assert.equal(isSafeSpec({ name: "pkg", version: "1.0.0 && echo hi" }), false);
  assert.equal(isSafeSpec({ name: "@scope/pkg", version: "1.2.3" }), true);

  const plan = buildFixPlan([suggestion({ installs: [{ name: "evil&calc", version: "1.0.0" }] })], deps);
  assert.equal(plan.steps.length, 0);
  assert.equal(plan.manual.length, 1);
});

test("orders safe steps before major upgrades", () => {
  const major = suggestion({ installs: [{ name: "pkg", version: "2.0.0" }] });
  const safe = suggestion({ package: "tool", installs: [{ name: "tool", version: "1.1.0" }] });
  const plan = buildFixPlan([major, safe], deps);
  assert.equal(plan.steps[0].installs[0].name, "tool");
  assert.equal(plan.steps[1].major, true);
});