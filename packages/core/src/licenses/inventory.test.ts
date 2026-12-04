import { test } from "node:test";
import assert from "node:assert/strict";
import { collectLicenses } from "./inventory.js";
import type { Dependency } from "../types.js";

const dep = (path: string, name: string, version: string, over: Partial<Dependency> = {}): Dependency => ({
  name,
  version,
  direct: false,
  path,
  ...over,
});

test("uses the lockfile license and only asks the registry when it is missing", async (t) => {
  const calls: string[] = [];
  t.mock.method(globalThis as any, "fetch", async (url: string) => {
    calls.push(url);
    return { ok: true, json: async () => ({ license: "GPL-3.0-only" }) } as unknown as Response;
  });

  const entries = await collectLicenses([
    dep("node_modules/a", "a", "1.0.0", { license: "MIT" }),
    dep("node_modules/b", "b", "1.0.0"),
  ]);

  assert.equal(calls.length, 1);
  assert.ok(calls[0].includes("/b/1.0.0"));
  const a = entries.find((e) => e.name === "a")!;
  const b = entries.find((e) => e.name === "b")!;
  assert.equal(a.category, "permissive");
  assert.equal(b.license, "GPL-3.0-only");
  assert.equal(b.category, "strong-copyleft");
});

test("keeps one entry per name@version and merges the direct and dev flags", async () => {
  const entries = await collectLicenses([
    dep("node_modules/x", "x", "1.0.0", { license: "MIT", direct: true, dev: false }),
    dep("node_modules/a/node_modules/x", "x", "1.0.0", { license: "MIT", dev: true }),
  ]);
  assert.equal(entries.length, 1);
  assert.equal(entries[0].direct, true);
  assert.equal(entries[0].dev, false);
});

test("marks a package unknown when the registry lookup fails", async (t) => {
  t.mock.method(globalThis as any, "fetch", async () => {
    throw new Error("offline");
  });
  const entries = await collectLicenses([dep("node_modules/z", "z", "1.0.0")]);
  assert.equal(entries[0].license, null);
  assert.equal(entries[0].category, "unknown");
});