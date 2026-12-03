import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadConfig, parseConfig, CONFIG_FILE } from "./config.js";

test("returns defaults when no config file exists", async () => {
  const dir = await mkdtemp(join(tmpdir(), "depguard-cfg-"));
  try {
    const cfg = await loadConfig(dir);
    assert.equal(cfg.failOn, "low");
    assert.deepEqual(cfg.ignore, []);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("loads a valid config file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "depguard-cfg-"));
  try {
    await writeFile(
      join(dir, CONFIG_FILE),
      JSON.stringify({ failOn: "high", ignore: [{ id: "GHSA-aaaa", reason: "dev only", expires: "2027-01-01" }] })
    );
    const cfg = await loadConfig(dir);
    assert.equal(cfg.failOn, "high");
    assert.equal(cfg.ignore[0].id, "GHSA-aaaa");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("rejects an invalid failOn value", () => {
  assert.throws(() => parseConfig({ failOn: "urgent" }), /failOn/);
});

test("rejects an ignore rule without a reason", () => {
  assert.throws(() => parseConfig({ ignore: [{ id: "GHSA-aaaa" }] }), /reason/);
});

test("rejects a malformed expiry date", () => {
  assert.throws(
    () => parseConfig({ ignore: [{ id: "GHSA-aaaa", reason: "x", expires: "next week" }] }),
    /expires/
  );
});