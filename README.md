# DepGuard

![CI](https://github.com/Cedric-Raichand/Depguard/actions/workflows/ci.yml/badge.svg)

A dependency security and health scanner for JavaScript and TypeScript projects.

DepGuard reads your `package.json` and `package-lock.json`, checks every direct and transitive dependency against the [OSV](https://osv.dev) vulnerability database, flags outdated packages, and tells you what to run to fix them. Scans run locally. No source code is uploaded and no project scripts are executed.

## Features

- Resolves exact installed versions from the lockfile, including transitive dependencies
- Vulnerability scanning with severity, summary, advisory link and fixed version
- Outdated detection for direct dependencies, labelled patch, minor or major
- Recommended upgrades grouped per package, with ready-to-run npm commands
- `inspect` shows why a package is in your project (the chain of parents) and what to do about it
- Policy controls: failure threshold (`--fail-on`) and an ignore list with reasons and expiry dates
- JSON export for other tools

## Status

Phase 1 (the CLI) is complete. A web dashboard, scan history, license checks, deprecated package detection and GitHub integration are planned. DepGuard is not published to npm yet.

## Setup

```bash
git clone <this repository>
cd depguard
npm install
npm run build
cd cli
npm link
```

`npm link` makes the `depguard` command available globally on your machine.

## Usage

Run these from the root folder of the project you want to scan (the folder containing `package.json` and `package-lock.json`).

```bash
depguard scan                      # full report
depguard scan --fail-on high       # exit with code 1 only for high or critical findings
depguard scan --json report.json   # also write the report as JSON
depguard inspect glob              # where a package comes from, its advisories, how to fix
depguard init                      # create a .depguardrc.json with starter settings
depguard fix --dry-run             # show the fix plan, change nothing
depguard fix                       # apply fixes one step at a time, asking before each
depguard fix --undo                # restore package.json and the lockfile from the last backup
depguard licenses                  # license inventory and review list
depguard licenses --prod --check   # ignore dev-only packages, exit 1 if anything needs review
```

### Exit codes

| Code | Meaning |
|------|---------|
| 0 | Policy passed |
| 1 | A finding at or above the `failOn` severity exists |
| 2 | DepGuard could not run (missing lockfile, bad config, and so on) |

## Configuration

`depguard init` creates `.depguardrc.json`:

```json
{
  "failOn": "high",
  "ignore": [
    {
      "id": "GHSA-xxxx-xxxx-xxxx",
      "reason": "Why this finding is acceptable for this project",
      "expires": "2027-03-01"
    }
  ]
}
```

- `failOn`: `critical`, `high`, `medium`, `low`, `info` or `none`. The `--fail-on` flag overrides it for one run.
- `ignore`: advisories you have reviewed. Every rule needs a `reason`. After the optional `expires` date the finding counts again. Rules that match nothing are reported so you can delete them.

## Use in CI

```yaml
- run: npm ci
- run: depguard scan --fail-on high
```

This repository runs DepGuard against itself on every push, pull request and weekly (see `.github/workflows/ci.yml`).

## How it works

1. Parse `package.json` and `package-lock.json` (lockfile version 2 or 3) into a list of installed packages.
2. Send package names and versions, and nothing else, to the OSV API and the npm registry.
3. Match advisories, classify updates, group them per package and print the report.

A finding means the installed version falls within an advisory's affected range. It does not mean your code is exploitable. Read the advisory (the `inspect` command prints its link) to judge whether you are affected.

## Known limitations

- npm lockfiles only (version 2 or 3). Yarn and pnpm are not supported yet.
- In npm workspaces projects, "direct" detection reads only the root `package.json`.
- Advisories without a severity rating are shown as `info`.
- Outdated detection needs network access to the npm registry. A package whose lookup fails is skipped.

## Project layout

```
depguard/
  packages/core/   scanning engine (parser, OSV, outdated, policy, reports)
  cli/             the depguard command
  .github/         CI workflow
```

## Roadmap

- [x] CLI with `scan`, `inspect` and `init`
- [x] Lockfile parsing, OSV scanning, outdated detection, JSON export
- [x] Policy: fail threshold and ignore rules with expiry
- [ ] Deprecated package detection
- [ ] Interactive `depguard fix`
- [ ] Web dashboard, accounts and scan history
- [ ] License analysis, GitHub integration, scheduled scans
