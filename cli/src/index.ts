#!/usr/bin/env node
import { Command } from "commander";
import { writeFile } from "node:fs/promises";
import { scanProject, summariseUpgrades, suggestFixes, inspectPackage, advisoryUrl } from "@depguard/core";
import type { Severity } from "@depguard/core";

const ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];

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

      const advice = summariseUpgrades(result.findings);
      if (advice.length > 0) {
        console.log("Recommended upgrades");
        console.log("--------------------");
        for (const a of advice) {
          const target = a.upgradeTo ? `-> ${a.upgradeTo}` : "-> no fix available";
          const flag = a.majorJump ? "  (MAJOR upgrade, check for breaking changes)" : "";
          console.log(
            `${a.package}@${a.installedVersion} ${target}  [${a.worstSeverity}, ${a.findingCount} finding(s)]${flag}`
          );
        }
        console.log("");
      }

      const fixes = suggestFixes(advice, result.dependencies);
      if (fixes.length > 0) {
        console.log("How to fix");
        console.log("----------");
        for (const fx of fixes) {
          console.log(`${fx.package} (${fx.kind}): ${fx.from} -> ${fx.to}`);
          console.log(`   Run:  ${fx.command}`);
          console.log(`   Note: ${fx.note}\n`);
        }
      }

      if (result.outdated.length > 0) {
        console.log("Outdated direct dependencies");
        console.log("----------------------------");
        for (const o of result.outdated) {
          const note = o.updateType === "major" ? "  (MAJOR, check for breaking changes)" : "";
          console.log(`${o.name}  ${o.installedVersion} -> ${o.latestVersion}  [${o.updateType}]${note}`);
          console.log(`   Run:  npm install ${o.name}@${o.latestVersion}`);
        }
        console.log("");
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

program
  .command("inspect <package>")
  .description("Show where a package comes from, its advisories and how to fix them")
  .action(async (pkgName: string) => {
    try {
      const result = await scanProject(process.cwd());
      const matches = inspectPackage(result, pkgName);

      if (matches.length === 0) {
        console.error(`Package "${pkgName}" was not found in this project's lockfile.`);
        process.exitCode = 2;
        return;
      }

      for (const m of matches) {
        const d = m.dependency;
        console.log(`${d.name}@${d.version}`);
        console.log(`  Type:  ${d.direct ? "direct" : "transitive"}, ${d.dev ? "development only" : "production"}`);
        console.log(`  Path:  ${d.path}`);

        console.log("  Required by:");
        if (d.direct) console.log("    declared directly in package.json");
        if (m.chains.length === 0 && !d.direct) {
          console.log("    no chain found from package.json (may be an optional or peer dependency)");
        }
        for (const chain of m.chains) {
          console.log("    " + [result.project, ...chain.map((c) => `${c.name}@${c.version}`)].join(" -> "));
        }

        if (m.findings.length === 0) {
          console.log("  Advisories: none\n");
          continue;
        }

        console.log(`  Advisories (${m.findings.length}):`);
        for (const f of m.findings) {
          console.log(`    [${f.severity.toUpperCase()}] ${f.vulnerabilityId}`);
          console.log(`      ${f.summary}`);
          console.log(`      ${advisoryUrl(f.vulnerabilityId)}`);
          console.log(`      Fixed in: ${f.fixedVersion ?? "no fixed version listed"}`);
        }

        const fixes = suggestFixes(summariseUpgrades(m.findings), result.dependencies);
        for (const fx of fixes) {
          console.log(`  Fix:   ${fx.command}`);
          console.log(`  Note:  ${fx.note}`);
        }

        if (!d.direct && m.chains.length > 0) {
          const parents = [...new Set(m.chains.map((c) => c[0].name))];
          const updatable = result.outdated.filter((o) => parents.includes(o.name));
          const upToDate = parents.filter((p) => !updatable.some((o) => o.name === p));

          for (const o of updatable) {
            console.log(`  Try first: npm install ${o.name}@${o.latestVersion}`);
          }
          if (upToDate.length > 0) {
            console.log(`  No newer version found for: ${upToDate.join(", ")}.`);
            console.log(`  Updating will not help yet. Options: wait for a release that bumps ${d.name}, or add an npm "overrides" entry and test carefully.`);
          }
        }
        console.log("");
      }
    } catch (err) {
      console.error(`Error: ${(err as Error).message}`);
      process.exitCode = 2;
    }
  });

program.parseAsync();