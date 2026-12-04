import { spawn } from "node:child_process";

/**
 * Runs npm with the given arguments and shows its output.
 * Arguments must already be validated (see isSafeSpec in @depguard/core):
 * on Windows npm is a .cmd file, which needs a shell.
 */
export function runNpm(args: string[], cwd: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", args, {
      cwd,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}