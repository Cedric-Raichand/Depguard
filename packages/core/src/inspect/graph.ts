import type { Dependency } from "../types.js";

/** Paths Node would check, in order, when `fromPath` requires `name`. */
function candidates(fromPath: string, name: string): string[] {
  const out: string[] = [];
  let base = fromPath;
  while (true) {
    out.push(`${base}/node_modules/${name}`);
    const idx = base.lastIndexOf("/node_modules/");
    if (idx === -1) break;
    base = base.slice(0, idx);
  }
  out.push(`node_modules/${name}`);
  return out;
}

function buildGraph(deps: Dependency[]): Map<string, string[]> {
  const byPath = new Map(deps.map((d) => [d.path, d]));
  const edges = new Map<string, string[]>();
  for (const d of deps) {
    const children: string[] = [];
    for (const name of d.requires ?? []) {
      const hit = candidates(d.path, name).find((p) => byPath.has(p));
      if (hit) children.push(hit);
    }
    edges.set(d.path, children);
  }
  return edges;
}

/** Shortest chain from each direct dependency to the target, shortest chains first. */
export function findChains(deps: Dependency[], target: Dependency, max = 3): Dependency[][] {
  const byPath = new Map(deps.map((d) => [d.path, d]));
  const edges = buildGraph(deps);
  const chains: Dependency[][] = [];

  for (const root of deps.filter((d) => d.direct)) {
    const prev = new Map<string, string | null>([[root.path, null]]);
    const queue = [root.path];
    while (queue.length > 0) {
      const current = queue.shift()!;
      if (current === target.path) break;
      for (const next of edges.get(current) ?? []) {
        if (!prev.has(next)) {
          prev.set(next, current);
          queue.push(next);
        }
      }
    }
    if (prev.has(target.path)) {
      const chain: Dependency[] = [];
      let p: string | null = target.path;
      while (p !== null) {
        chain.unshift(byPath.get(p)!);
        p = prev.get(p) ?? null;
      }
      chains.push(chain);
    }
  }
  return chains.sort((a, b) => a.length - b.length).slice(0, max);
}