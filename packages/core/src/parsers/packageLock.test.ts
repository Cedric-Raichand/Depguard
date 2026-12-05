import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseProject } from "./packageLock.js";

async function makeProject(pkg: object, lock?: object) {
  const dir = await mkdtemp(join(tmpdir(), "depguard-"));
  await writeFile(join(dir, "package.json"), JSON.stringify(pkg));
  if (lock) await writeFile(join(dir, "package-lock.json"), JSON.stringify(lock));
  return dir;
}

test("separates direct and transitive dependencies", async () => {
  const dir = await makeProject(
    { name: "demo", dependencies: { a: "^1.0.0" } },
    {
      lockfileVersion: 3,
      packages: {
        "": { name: "demo" },
        "node_modules/a": { version: "1.2.0" },
        "node_modules/a/node_modules/b": { version: "2.0.0" },
      },
    }
  );
  try {
    const { name, dependencies } = await parseProject(dir);
    assert.equal(name, "demo");
    assert.equal(dependencies.length, 2);
    const a = dependencies.find((d) => d.name === "a")!;
    const b = dependencies.find((d) => d.name === "b")!;
    assert.equal(a.version, "1.2.0");
    assert.equal(a.direct, true);
    assert.equal(b.direct, false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("gives a clear error when the lockfile is missing", async () => {
  const dir = await makeProject({ name: "demo" });
  try {
    await assert.rejects(parseProject(dir), /package-lock\.json/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("records the dev-only flag and what each package requires", async () => {
  const dir = await makeProject(
    { name: "demo", devDependencies: { tool: "^1.0.0" } },
    {
      lockfileVersion: 3,
      packages: {
        "": { name: "demo" },
        "node_modules/tool": { version: "1.0.0", dev: true, dependencies: { helper: "^2.0.0" } },
        "node_modules/helper": { version: "2.0.0", dev: true },
      },
    }
  );
  try {
    const { dependencies } = await parseProject(dir);
    const tool = dependencies.find((d) => d.name === "tool")!;
    assert.equal(tool.dev, true);
    assert.deepEqual(tool.requires, ["helper"]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("ignores workspace packages that are not installed from node_modules", async () => {
  const dir = await makeProject(
    { name: "mono", dependencies: { a: "^1.0.0" } },
    {
      lockfileVersion: 3,
      packages: {
        "": { name: "mono" },
        "packages/core": { version: "0.1.0" },
        "node_modules/a": { version: "1.0.0" },
      },
    }
  );
  try {
    const { dependencies } = await parseProject(dir);
    assert.equal(dependencies.length, 1);
    assert.equal(dependencies[0].name, "a");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("reads license metadata from lockfile entries", async () => {
  const dir = await makeProject(
    { name: "demo", dependencies: { a: "^1.0.0", b: "^1.0.0", c: "^1.0.0" } },
    {
      lockfileVersion: 3,
      packages: {
        "": { name: "demo" },
        "node_modules/a": { version: "1.0.0", license: "MIT" },
        "node_modules/b": { version: "1.0.0", license: { type: "ISC" } },
        "node_modules/c": { version: "1.0.0" },
      },
    }
  );
  try {
    const { dependencies } = await parseProject(dir);
    const byName = (n: string) => dependencies.find((d) => d.name === n)!;
    assert.equal(byName("a").license, "MIT");
    assert.equal(byName("b").license, "ISC");
    assert.equal(byName("c").license, undefined);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});