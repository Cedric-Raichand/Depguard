import type { Command } from "commander";
import { writeFile } from "node:fs/promises";
import { parseProject, collectLicenses, summariseLicenses } from "@depguard/core";
import type { LicenseCategory } from "@depguard/core";

const LABELS: Record<LicenseCategory, string> = {
  permissive: "permissive",
  "weak-copyleft": "weak copyleft",
  "strong-copyleft": "strong copyleft",
  unknown: "unknown",
};

const TOP = 15;
const MAX_LISTED = 50;

export function registerLicenses(program: Command): void {
  program
    .command("licenses")
    .description("List the licenses of your dependencies and flag the ones that need review")
    .option("--prod", "ignore packages that are only used for development")
    .option("--json <file>", "write the full license inventory as JSON")
    .option("--check", "exit with code 1 if any package needs review")
    .action(async (opts) => {
      try {
        const { name, dependencies } = await parseProject(process.cwd());
        const entries = await collectLicenses(dependencies);
        const summary = summariseLicenses(entries, Boolean(opts.prod));

        console.log(`License Report\n`);
        console.log(`Project: ${name}`);
        console.log(`Packages: ${summary.total}${opts.prod ? " (production only)" : ""}\n`);

        console.log("By category");
        for (const c of Object.keys(LABELS) as LicenseCategory[]) {
          console.log(`  ${LABELS[c].padEnd(16)} ${summary.byCategory[c]}`);
        }
        console.log("");

        console.log("Most common licenses");
        for (const l of summary.byLicense.slice(0, TOP)) {
          console.log(`  ${l.license.padEnd(28)} ${l.count}`);
        }
        if (summary.byLicense.length > TOP) {
          console.log(`  ... and ${summary.byLicense.length - TOP} more`);
        }
        console.log("");

        if (summary.flagged.length > 0) {
          console.log("Needs review (strong copyleft or unknown)");
          console.log("-----------------------------------------");
          for (const e of summary.flagged.slice(0, MAX_LISTED)) {
            const kind = e.direct ? "direct" : "transitive";
            const scope = e.dev ? "development only" : "production";
            console.log(`${e.name}@${e.version}  (${kind}, ${scope})`);
            console.log(`   License: ${e.license ?? "none declared"}  [${LABELS[e.category]}]`);
          }
          if (summary.flagged.length > MAX_LISTED) {
            console.log(`... and ${summary.flagged.length - MAX_LISTED} more (use --json for the full list)`);
          }
          console.log("");
        } else {
          console.log("Nothing needs review.\n");
        }

        if (summary.weak.length > 0) {
          console.log("Weak copyleft (usually fine to use; read the terms before modifying or redistributing)");
          console.log("------------------------------------------------------------------------------------");
          for (const e of summary.weak.slice(0, MAX_LISTED)) {
            console.log(`${e.name}@${e.version}  ${e.license}`);
          }
          console.log("");
        }

        console.log("Licenses come from each package's own metadata, which can be missing or wrong.");
        console.log("This is information, not legal advice.");

        if (opts.json) {
          const used = opts.prod ? entries.filter((e) => !e.dev) : entries;
          await writeFile(
            opts.json,
            JSON.stringify(
              { project: name, byCategory: summary.byCategory, byLicense: summary.byLicense, entries: used },
              null,
              2
            )
          );
          console.log(`\nInventory written to ${opts.json}`);
        }

        if (opts.check) process.exitCode = summary.flagged.length > 0 ? 1 : 0;
      } catch (err) {
        console.error(`Error: ${(err as Error).message}`);
        process.exitCode = 2;
      }
    });
}