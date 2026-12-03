import { test } from "node:test";
import assert from "node:assert/strict";
import { classifyUpdate } from "./classify.js";

test("detects patch, minor and major updates", () => {
  assert.equal(classifyUpdate("1.0.0", "1.0.1"), "patch");
  assert.equal(classifyUpdate("1.0.0", "1.2.0"), "minor");
  assert.equal(classifyUpdate("1.9.9", "2.0.0"), "major");
});

test("returns null when already on the latest version", () => {
  assert.equal(classifyUpdate("2.8.5", "2.8.5"), null);
});

test("returns null when installed is newer than latest", () => {
  assert.equal(classifyUpdate("3.0.0", "2.9.0"), null);
});

test("compares versions numerically, not as strings", () => {
  assert.equal(classifyUpdate("9.0.0", "10.0.0"), "major");
});

test("returns null for invalid versions", () => {
  assert.equal(classifyUpdate("not-a-version", "1.0.0"), null);
});