import semver from "semver";
import type { UpdateType } from "../types.js";

/** Returns the kind of update from installed to latest, or null if there is nothing newer. */
export function classifyUpdate(installed: string, latest: string): UpdateType | null {
  if (!semver.valid(installed) || !semver.valid(latest)) return null;
  if (!semver.gt(latest, installed)) return null;

  switch (semver.diff(installed, latest)) {
    case "major":
    case "premajor":
      return "major";
    case "minor":
    case "preminor":
      return "minor";
    default:
      return "patch";
  }
}