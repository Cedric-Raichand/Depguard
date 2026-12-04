import { test } from "node:test";
import assert from "node:assert/strict";
import { checkDeprecated, extractDeprecation } from "./registry.js";
import type { Dependency } from "../types.js";

const dep = (path: string, name: string, version: string, over: Partial<Dependency> = {}): Dependency => ({
  name,
  version,
  direct: false,
  path,
  ...over,
});

test("reads the deprecation message from a manifest", () => {
  assert.equal(extractDeprecation({ deprecated: "  Use new-lib instead  " }), "Use new-lib instead");
});

test("treats missing, empty or non-string values as not deprecated", () => {
  assert.equal(extractDeprecation({}), null);
  assert.equal(extractDeprecation({ deprecated: "" }), null);
  assert.equal(extractDeprecation({ deprecated: true }), null);
  assert.equal(extractDeprecation(null), null);
});

test("checks each name@version once and reports deprecated packages", async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis as any, "fetch", async (url: string) => {
    calls.push(url);
    const body = url.includes("/old-lib/") ? { deprecated: "Use new-lib instead" } : {};
    return { ok: true, json: async () => body } as unknown as Response;
  });

  const result = await checkDeprecated([
    dep("node_modules/old-lib", "old-lib", "1.0.0", { direct: true }),
    dep("node_modules/a/node_modules/old-lib", "old-lib", "1.0.0"),
    dep("node_modules/fine", "fine", "2.0.0"),
  ]);

  assert.equal(calls.length, 2);
  assert.equal(result.length, 1);
  assert.equal(result[0].name, "old-lib");
  assert.equal(result[0].direct, true);
  assert.equal(result[0].message, "Use new-lib instead");
});

test("skips packages whose lookup fails", async (t) => {
  t.mock.method(globalThis as any, "fetch", async () => {
    throw new Error("offline");
  });
  const result = await checkDeprecated([dep("node_modules/x", "x", "1.0.0")]);
  assert.deepEqual(result, []);
});