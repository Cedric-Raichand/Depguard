import { test } from "node:test";
import assert from "node:assert/strict";
import { findChains } from "./graph.js";
import type { Dependency } from "../types.js";

const d = (path: string, name: string, version: string, over: Partial<Dependency> = {}): Dependency => ({
  name,
  version,
  direct: false,
  path,
  ...over,
});

test("finds the chain from a direct dependency to a transitive one", () => {
  const deps = [
    d("node_modules/tool", "tool", "1.0.0", { direct: true, requires: ["mid"] }),
    d("node_modules/mid", "mid", "2.0.0", { requires: ["glob"] }),
    d("node_modules/glob", "glob", "11.1.0"),
  ];
  const chains = findChains(deps, deps[2]);
  assert.deepEqual(chains[0].map((c) => c.name), ["tool", "mid", "glob"]);
});

test("resolves nested copies before top-level ones", () => {
  const deps = [
    d("node_modules/a", "a", "1.0.0", { direct: true, requires: ["x"] }),
    d("node_modules/a/node_modules/x", "x", "1.0.0"),
    d("node_modules/x", "x", "2.0.0", { direct: true }),
  ];
  const nested = findChains(deps, deps[1]);
  assert.deepEqual(nested[0].map((c) => `${c.name}@${c.version}`), ["a@1.0.0", "x@1.0.0"]);
  const top = findChains(deps, deps[2]);
  assert.deepEqual(top[0].map((c) => `${c.name}@${c.version}`), ["x@2.0.0"]);
});

test("returns no chains for a package nothing requires", () => {
  const deps = [
    d("node_modules/a", "a", "1.0.0", { direct: true }),
    d("node_modules/orphan", "orphan", "1.0.0"),
  ];
  assert.equal(findChains(deps, deps[1]).length, 0);
});