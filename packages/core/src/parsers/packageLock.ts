import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Dependency } from "../types.js";
import { normalizeLicense } from "../licenses/classify.js";

interface LockPackage {
  version?: string;
  dev?: boolean;
  license?: unknown;
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}

export async function parseProject(dir: string): Promise<{ name: string; dependencies: Dependency[] }> {
  let pkg, lock;
  try {
    pkg = JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
  } catch {
    throw new Error(`No package.json found in ${dir}. Run depguard from your project's root folder.`);
  }
  try {
    lock = JSON.parse(await readFile(join(dir, "package-lock.json"), "utf8"));
  } catch {
    throw new Error(`No package-lock.json found in ${dir}. Run "npm install" first to generate one.`);
  }

  if (!lock.packages) {
    throw new Error("Unsupported lockfile: expected lockfileVersion 2 or 3 (npm 7+).");
  }

  const declared = new Set<string>([
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.devDependencies ?? {}),
  ]);

  const dependencies: Dependency[] = [];
  for (const [path, info] of Object.entries<LockPackage>(lock.packages)) {
    if (path === "" || !path.includes("node_modules/") || !info.version) continue; // skip the root project and workspace packages
    const name = path.split("node_modules/").pop()!;
    dependencies.push({
      name,
      version: info.version,
      direct: path === `node_modules/${name}` && declared.has(name),
      path,
      dev: info.dev === true,
      license: normalizeLicense(info.license) ?? undefined,
      requires: [
        ...Object.keys(info.dependencies ?? {}),
        ...Object.keys(info.optionalDependencies ?? {}),
      ],
    });
  }
  return { name: pkg.name ?? "unnamed-project", dependencies };
}