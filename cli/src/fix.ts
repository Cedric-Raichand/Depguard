import type { Command } from "commander";
import { createInterface } from "node:readline/promises";
import {
  scanProject,
  loadConfig,
  applyIgnores,
  summariseUpgrades,
  suggestFixes,
  buildFixPlan,
  npmArgs,
  createBackup,
  restoreLatestBackup,
  BACKUP_DIR,
} from "@depguard/core";
import { runNpm } from "./npm.js";

export function registerFix(program: Command): void {
  program
    .command("fix")
    .description("Apply the suggested dependency fixes, asking before each one")
    .option("--dry-run", "show the plan without changing anything")
    .option("--yes", "run non-major steps without asking (major upgrades are still confirmed)")
    .option("--ignore-scripts", "pass --ignore-scripts to npm so install scripts do not run")
    .option("--undo", "restore package.json and package-lock.json from the latest backup")
    .action(async (opts) => {
      try {
        const cwd = process.cwd();

        if (opts.undo) {
          const restored = await restoreLatestBackup(cwd);
          if (!restored) {
            console.error(`No backup found in ${BACKUP_DIR}.`);
            process.exitCode = 2;
            return;
          }
          console.log(`Restored package.json and package-lock.json from ${restored}`);
          console.log(`Run "npm ci" to reinstall exactly what the restored lockfile describes.`);
          return;
        }

        const config = await loadConfig(cwd);
        const scanned = await scanProject(cwd);
        const policy = applyIgnores(scanned.findings, config.ignore);
        const advice = summariseUpgrades(policy.active);
        const suggestions = suggestFixes(advice, scanned.dependencies, scanned.outdated);
        const plan = buildFixPlan(suggestions, scanned.dependencies);

        console.log(`Project: ${scanned.project}`);
        console.log(`Findings to address: ${policy.active.length}\n`);

        if (plan.steps.length === 0) {
          console.log("Nothing DepGuard can fix automatically.\n");
        } else {
          console.log("Fix plan");
          console.log("--------");
          plan.steps.forEach((s, i) => {
            console.log(`${i + 1}. ${s.command}${s.major ? "   (MAJOR upgrade)" : ""}`);
            console.log(`   Fixes: ${s.resolves.join(", ")}`);
          });
          console.log("");
        }

        if (plan.manual.length > 0) {
          console.log("Needs manual action");
          console.log("-------------------");
          for (const m of plan.manual) {
            console.log(`${m.package}@${m.from} -> ${m.to} (${m.kind})`);
            if (m.command) console.log(`   Run:  ${m.command}`);
            console.log(`   Note: ${m.note}`);
          }
          console.log("");
        }

        if (plan.steps.length === 0) return;
        if (opts.dryRun) {
          console.log("Dry run: nothing was changed.");
          return;
        }

        const interactive = Boolean(process.stdin.isTTY);
        if (!interactive && !opts.yes) {
          throw new Error(
            "depguard fix needs an interactive terminal. Use --dry-run to see the plan, or --yes to approve non-major steps automatically."
          );
        }

        const backup = await createBackup(cwd);
        console.log(`Backup saved to ${backup}`);
        console.log(`Restore it any time with "depguard fix --undo". Add ${BACKUP_DIR}/ to your .gitignore.\n`);

        const rl = interactive ? createInterface({ input: process.stdin, output: process.stdout }) : null;
        let applied = 0;
        let failed = false;

        try {
          for (const [i, step] of plan.steps.entries()) {
            console.log(`Step ${i + 1}/${plan.steps.length}: ${step.command}`);

            if (step.major || !opts.yes) {
              if (!rl) {
                console.log("   Skipped: major upgrades need an interactive terminal.\n");
                continue;
              }
              const question = step.major
                ? "   MAJOR upgrade, it may break your code. Run it? [y/N] "
                : "   Run it? [y/N] ";
              const answer = (await rl.question(question)).trim().toLowerCase();
              if (answer !== "y" && answer !== "yes") {
                console.log("   Skipped.\n");
                continue;
              }
            }

            const args = npmArgs(step);
            if (opts.ignoreScripts) args.push("--ignore-scripts");

            const code = await runNpm(args, cwd);
            if (code !== 0) {
              console.error(`   npm exited with code ${code}. Stopping.`);
              failed = true;
              break;
            }
            applied++;
            console.log("");
          }
        } finally {
          rl?.close();
        }

        if (failed) {
          console.log(`A step failed. Restore your files with "depguard fix --undo", then run "npm ci".`);
          process.exitCode = 2;
          return;
        }
        if (applied === 0) {
          console.log("No changes were made.");
          return;
        }

        console.log("Rescanning...\n");
        const after = await scanProject(cwd);
        const afterPolicy = applyIgnores(after.findings, config.ignore);

        console.log(`Findings before: ${policy.active.length}`);
        console.log(`Findings after:  ${afterPolicy.active.length}`);
        for (const f of afterPolicy.active) {
          console.log(`  [${f.severity.toUpperCase()}] ${f.package}@${f.installedVersion}  ${f.vulnerabilityId}`);
        }
        console.log(`\nNext: run your project's tests. If something broke, run "depguard fix --undo", then "npm ci".`);
      } catch (err) {
        console.error(`Error: ${(err as Error).message}`);
        process.exitCode = 2;
      }
    });
}