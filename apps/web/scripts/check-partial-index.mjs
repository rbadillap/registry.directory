// Checks that a partial index changed what it was asked to and nothing else.
// The "Index registries" workflow runs it before committing, because there
// nobody reads the diff first.
//
//   node scripts/check-partial-index.mjs --only=key,key    (from apps/web)
//
// It compares apps/web/data in the working tree with the last commit. It says
// nothing about whether the data is honest: that is views-check.mjs.

import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { DATA_DIR, WEB_DIR, readJsonFile } from "./lib/data-io.mjs";

/**
 * @param {object} run
 * @param {string[]} run.only     the keys the run was asked for
 * @param {string[]} run.changed  changed paths, relative to data/
 * @param {object} run.before     manifest.json as committed
 * @param {object} run.after      manifest.json as the run left it
 * @returns {string[]} one line per problem; empty when the run is clean
 */
export function partialIndexProblems({ only, changed, before, after }) {
  const problems = [];

  // collections.json groups every registry, so any new view can move it.
  const allowed = new Set([
    "manifest.json",
    "collections.json",
    ...only.map((key) => `registries/${key}.json`),
  ]);
  for (const path of changed) {
    if (!allowed.has(path)) problems.push(`data/${path} changed, and this run was not about it`);
  }

  const recordsBefore = new Map((before?.registries ?? []).map((r) => [r.key, r]));
  const recordsAfter = new Map((after?.registries ?? []).map((r) => [r.key, r]));

  for (const key of only) {
    const record = recordsAfter.get(key);
    if (!record) problems.push(`${key} is not in the manifest: is that its key in directory.json?`);
    else if (record.status === "missing") {
      problems.push(`${key} could not be read and has no earlier copy: ${record.error ?? "unknown"}`);
    }
  }

  const asked = new Set(only);
  for (const key of new Set([...recordsBefore.keys(), ...recordsAfter.keys()])) {
    if (asked.has(key)) continue;
    if (JSON.stringify(recordsBefore.get(key)) !== JSON.stringify(recordsAfter.get(key))) {
      problems.push(`the manifest record of ${key} changed, and this run was not about it`);
    }
  }

  return problems;
}

function git(...args) {
  return execFileSync("git", args, { cwd: WEB_DIR, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

function changedDataFiles() {
  const root = "apps/web/data/";
  return git("status", "--porcelain", "-z", "--no-renames", "--untracked-files=all", "--", "data")
    .split("\0")
    .filter(Boolean)
    .map((line) => line.slice(3))
    .map((path) => (path.startsWith(root) ? path.slice(root.length) : path));
}

async function main() {
  const arg = process.argv.find((a) => a.startsWith("--only="));
  const only = (arg ?? "").slice("--only=".length).split(",").map((k) => k.trim()).filter(Boolean);
  if (only.length === 0) {
    console.error("Usage: node scripts/check-partial-index.mjs --only=key,key");
    process.exit(1);
  }

  const problems = partialIndexProblems({
    only,
    changed: changedDataFiles(),
    before: JSON.parse(git("show", "HEAD:./data/manifest.json")),
    after: await readJsonFile(join(DATA_DIR, "manifest.json")),
  });

  if (problems.length > 0) {
    console.error("The partial index is not safe to commit:\n");
    for (const problem of problems) console.error(`  ✗ ${problem}`);
    process.exit(1);
  }
  console.log(`partial index ok: only ${only.join(", ")} changed`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
