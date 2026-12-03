export * from "./types.js";
export { scanProject } from "./scan.js";
export { parseProject } from "./parsers/packageLock.js";
export { summariseUpgrades, SEVERITY_ORDER } from "./report/summariseUpgrades.js";
export type { UpgradeAdvice } from "./report/summariseUpgrades.js";
export { classifyUpdate } from "./outdated/classify.js";