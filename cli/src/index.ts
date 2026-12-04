#!/usr/bin/env node
import { Command } from "commander";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  scanProject,
  summariseUpgrades,
  suggestFixes,
  inspectPackage,
  advisoryUrl,
  loadConfig,
  applyIgnores,
  shouldFail,
  isFailOn,
  CONFIG_FILE,
  FAIL_ON_VALUES,
} from "@depguard/core";
import { registerFix } from "./fix.js";
import { registerLicenses } from "./licenses.js";
import type { Severity } from "@depguard/core";

const ORDER: Severity[] = ["critical", "high", "medium", "low", "info"];

const program = new Command();
program.name("depguard").description("Dependency security and health scanner").version("0.1.0");

program
  .command("scan")
  .description("Scan the current project's dependencies")
  .option("--json <file>", "export the full report as JSON")
  .option(
    "--fail-on <severity>",
    `exit with code 1 only if a finding at or above this severity exists (${FAIL_ON_VALUES.join(", ")})`
  )
  .action(async (opts) => {
    try {
      const cwd = process.cwd();
      const config = await loadConfig(cwd);

      let failOn = config.failOn;
      if (opts.failOn !== undefined) {
        if (!isFailOn(opts.failOn)) {
          throw new Error(`Invalid --fail-on value "${opts.failOn}". Use one of: ${FAIL_ON_VALUES.join(", ")}.`);
        }
        failOn = opts.failOn;
      }

      const scanned = await scanProject(cwd);
      const policy = applyIgnores(scanned.findings, config.ignore);
      const result = { ...scanned, findings: policy.active };
      const direct = result.dependencies.filter((d) => d.direct).length;

      const counts: Record<string, number> = {};
      for (const f of result.findings) counts[f.severity] = (counts[f.severity] ?? 0) + 1;

      console.log(`DepGuard Security Report\n`);
      console.log(`Project: ${result.project}`);
      console.log(`Dependencies scanned: ${result.dependencies.length} (${direct} direct)`);
      console.log(`Vulnerabilities found: ${result.findings.length}`);
      for (const s of ORDER) console.log(`  ${s.padEnd(9)} ${counts[s] ?? 0}`);
      if (policy.ignored.length > 0) console.log(`Ignored by ${CONFIG_FILE}: ${policy.ignored.length}`);
      console.log(`Outdated direct dependencies: ${result.outdated.length}`);
      console.log(`Deprecated packages: ${result.deprecated.length}`);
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

      const fixes = suggestFixes(advice, result.dependencies, result.outdated);
      if (fixes.length > 0) {
        console.log("How to fix");
        console.log("----------");
        for (const fx of fixes) {
          console.log(`${fx.package} (${fx.kind}): ${fx.from} -> ${fx.to}`);
          if (fx.command) console.log(`   Run:  ${fx.command}`);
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

      if (result.deprecated.length > 0) {
        console.log("Deprecated packages");
        console.log("-------------------");
        for (const p of result.deprecated) {
          const kind = p.direct ? "direct" : "transitive";
          const scope = p.dev ? "development only" : "production";
          console.log(`${p.name}@${p.version}  (${kind}, ${scope})`);
          console.log(`   ${p.message.length > 160 ? p.message.slice(0, 157) + "..." : p.message}`);
          console.log(`   Run "depguard inspect ${p.name}" to see what depends on it.`);
        }
        console.log("");
      }

      if (policy.ignored.length > 0) {
        console.log("Ignored findings");
        console.log("----------------");
        for (const { finding, rule } of policy.ignored) {
          const until = rule.expires ? ` (until ${rule.expires})` : "";
          console.log(`${finding.package}@${finding.installedVersion}  ${finding.vulnerabilityId}${until}`);
          console.log(`   Reason: ${rule.reason}`);
        }
        console.log("");
      }

      for (const rule of policy.expiredRules) {
        console.log(`Warning: ignore rule for ${rule.id} expired on ${rule.expires}. Its finding counts again.`);
      }
      for (const rule of policy.unusedRules) {
        console.log(`Note: ignore rule for ${rule.id} matched nothing. It can probably be removed.`);
      }
      if (policy.expiredRules.length > 0 || policy.unusedRules.length > 0) console.log("");

      if (opts.json) {
        await writeFile(opts.json, JSON.stringify({ ...result, ignored: policy.ignored }, null, 2));
        console.log(`Report written to ${opts.json}`);
      }

      const fail = shouldFail(result.findings, failOn);
      console.log(`Policy: fail on ${failOn} -> ${fail ? "FAIL" : "PASS"}`);
      process.exitCode = fail ? 1 : 0;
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
        const dp = result.deprecated.find((p) => p.name === d.name && p.version === d.version);
        if (dp) console.log(`  Deprecated: ${dp.message}`);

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

        const fixes = suggestFixes(summariseUpgrades(m.findings), result.dependencies, result.outdated);
        for (const fx of fixes) {
          if (fx.command) console.log(`  Fix:   ${fx.command}`);
          console.log(`  Note:  ${fx.note}`);
        }
        console.log("");
      }
    } catch (err) {
      console.error(`Error: ${(err as Error).message}`);
      process.exitCode = 2;
    }
  });

program
  .command("init")
  .description(`Create a ${CONFIG_FILE} file with starter settings`)
  .option("--force", "overwrite an existing config file")
  .action(async (opts) => {
    try {
      const path = join(process.cwd(), CONFIG_FILE);
      const starter = { failOn: "high", ignore: [] };
      await writeFile(path, JSON.stringify(starter, null, 2) + "\n", { flag: opts.force ? "w" : "wx" });

      console.log(`Created ${CONFIG_FILE}`);
      console.log(`  failOn: "high"  -> "depguard scan" exits with code 1 only for high or critical findings.`);
      console.log(`\nTo accept a finding you have reviewed, add it to "ignore":`);
      console.log(`  { "id": "GHSA-xxxx-xxxx-xxxx", "reason": "why this is acceptable", "expires": "2027-03-01" }`);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "EEXIST") {
        console.error(`${CONFIG_FILE} already exists. Use "depguard init --force" to overwrite it.`);
      } else {
        console.error(`Error: ${(err as Error).message}`);
      }
      process.exitCode = 2;
    }
  });

 registerFix(program);
registerLicenses(program);

program.parseAsync();