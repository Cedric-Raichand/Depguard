import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBackup, restoreLatestBackup } from "./backup.js";

async function makeDir(pkg: string, lock: string) {
  const dir = await mkdtemp(join(tmpdir(), "depguard-bak-"));
  await writeFile(join(dir, "package.json"), pkg);
  await writeFile(join(dir, "package-lock.json"), lock);
  return dir;
}

test("backs up and restores package.json and package-lock.json", async () => {
  const dir = await makeDir("pkg-original", "lock-original");
  try {
    await createBackup(dir);
    await writeFile(join(dir, "package.json"), "pkg-changed");
    await writeFile(join(dir, "package-lock.json"), "lock-changed");

    const restored = await restoreLatestBackup(dir);
    assert.ok(restored);
    assert.equal(await readFile(join(dir, "package.json"), "utf8"), "pkg-original");
    assert.equal(await readFile(join(dir, "package-lock.json"), "utf8"), "lock-original");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("restores the most recent backup when there are several", async () => {
  const dir = await makeDir("v1", "l1");
  try {
    await createBackup(dir, new Date("2026-12-01T10:00:00Z"));
    await writeFile(join(dir, "package.json"), "v2");
    await createBackup(dir, new Date("2026-12-02T10:00:00Z"));
    await writeFile(join(dir, "package.json"), "v3");

    await restoreLatestBackup(dir);
    assert.equal(await readFile(join(dir, "package.json"), "utf8"), "v2");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("returns null when there is no backup", async () => {
  const dir = await makeDir("a", "b");
  try {
    assert.equal(await restoreLatestBackup(dir), null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});