#!/usr/bin/env node
import { Command } from "commander";
import { writeFile } from "node:fs/promises";
import { scanProject } from "@depguard/core";

const program = new Command();
program.name("depguard").description("Dependency security and health scanner").version("0.1.0");

program
  .command("scan")
  .description("Scan the current project's dependencies")
  .option("--json <file>", "export the full report as JSON")
  .action(async (opts) => {
    const result = await scanProject(process.cwd());
    const direct = result.dependencies.filter((d) => d.direct).length;

    console.log(`DepGuard Security Report\n`);
    console.log(`Project: ${result.project}`);
    console.log(`Dependencies scanned: ${result.dependencies.length} (${direct} direct)`);
    console.log(`Vulnerabilities found: ${result.findings.length}`);
    for (const f of result.findings) {
      console.log(`  [${f.severity}] ${f.package}@${f.installedVersion}  ${f.vulnerabilityId}`);
    }

    if (opts.json) {
      await writeFile(opts.json, JSON.stringify(result, null, 2));
      console.log(`\nReport written to ${opts.json}`);
    }
    process.exitCode = result.findings.length > 0 ? 1 : 0;
  });

program.parseAsync();