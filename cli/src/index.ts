#!/usr/bin/env node
import { Command } from "commander";
import { writeFile } from "node:fs/promises";
import { scanProject } from "@depguard/core";
import type { Severity } from "@depguard/core";

const ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];
export { summariseUpgrades, SEVERITY_ORDER } from "./report/summariseUpgrades.js";
export type { UpgradeAdvice } from "./report/summariseUpgrades.js";

const program = new Command();
program.name("depguard").description("Dependency security and health scanner").version("0.1.0");

program
  .command("scan")
  .description("Scan the current project's dependencies")
  .option("--json <file>", "export the full report as JSON")
  .action(async (opts) => {
    try {
      const result = await scanProject(process.cwd());
      const direct = result.dependencies.filter((d) => d.direct).length;

      const counts: Record<string, number> = {};
      for (const f of result.findings) counts[f.severity] = (counts[f.severity] ?? 0) + 1;

      console.log(`DepGuard Security Report\n`);
      console.log(`Project: ${result.project}`);
      console.log(`Dependencies scanned: ${result.dependencies.length} (${direct} direct)`);
      console.log(`Vulnerabilities found: ${result.findings.length}`);
      for (const s of ORDER) console.log(`  ${s.padEnd(9)} ${counts[s] ?? 0}`);
      console.log("");

      const sorted = [...result.findings].sort(
        (a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity)
      );
      for (const f of sorted) {
        console.log(`[${f.severity.toUpperCase()}] ${f.package}@${f.installedVersion}  ${f.vulnerabilityId}`);
        console.log(`   ${f.summary}`);
        console.log(`   Fix: ${f.fixedVersion ? `upgrade to ${f.fixedVersion} or later` : "no fixed version listed"}\n`);
      }

      if (opts.json) {
        await writeFile(opts.json, JSON.stringify(result, null, 2));
        console.log(`Report written to ${opts.json}`);
      }
      process.exitCode = result.findings.length > 0 ? 1 : 0;
    } catch (err) {
      console.error(`Error: ${(err as Error).message}`);
      process.exitCode = 2;
    }
  });

program.parseAsync();