import { copyFile, mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";

export const BACKUP_DIR = ".depguard-backup";
const FILES = ["package.json", "package-lock.json"];

/** Copies package.json and package-lock.json into .depguard-backup/<timestamp>/. */
export async function createBackup(dir: string, now = new Date()): Promise<string> {
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  const target = join(dir, BACKUP_DIR, stamp);
  await mkdir(target, { recursive: true });
  for (const file of FILES) {
    await copyFile(join(dir, file), join(target, file));
  }
  return target;
}

/** Restores the most recent backup. Returns its folder, or null if there is none. */
export async function restoreLatestBackup(dir: string): Promise<string | null> {
  let entries: string[];
  try {
    entries = await readdir(join(dir, BACKUP_DIR));
  } catch {
    return null;
  }
  const latest = entries.sort().at(-1);
  if (!latest) return null;

  const source = join(dir, BACKUP_DIR, latest);
  for (const file of FILES) {
    await copyFile(join(source, file), join(dir, file));
  }
  return source;
}