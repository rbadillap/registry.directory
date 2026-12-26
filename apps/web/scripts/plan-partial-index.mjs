// Decides which registries the "Index registries" workflow indexes, before it
// spends any time on it.
//
//   node scripts/plan-partial-index.mjs --base=<commit> [--only=key,key]
//
// Prints the keys, separated by commas. Without --only they are the registries
// that this branch adds to the directory since <commit>, where it left main.
// With --only, it stops if the branch adds another one that has no data yet:
// the pull request would go to main without it.

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { REGISTRIES_DIR, WEB_DIR, loadDirectory, registryKey } from "./lib/data-io.mjs";

/** What happened to the entries of public/directory.json, by registry key. */
export function directoryChanges(before, after) {
  const was = new Map(before.map((entry) => [registryKey(entry), entry]));
  const is = new Map(after.map((entry) => [registryKey(entry), entry]));
  return {
    added: [...is].filter(([key]) => !was.has(key)).map(([, entry]) => entry),
    edited: [...is]
      .filter(([key, entry]) => was.has(key) && JSON.stringify(was.get(key)) !== JSON.stringify(entry))
      .map(([, entry]) => entry),
    removed: [...was].filter(([key]) => !is.has(key)).map(([, entry]) => entry),
  };
}

/**
 * @param {object} request
 * @param {string[]} request.only                the keys asked for, or none
 * @param {object[]} request.before              directory entries where the branch left main
 * @param {object[]} request.after               directory entries of the branch
 * @param {(key: string) => boolean} request.hasData  whether the branch holds that registry's data
 * @returns {{ keys: string[], problems: string[] }}
 */
export function planPartialIndex({ only, before, after, hasData }) {
  const listed = new Set(after.map(registryKey));
  const added = directoryChanges(before, after).added.map(registryKey);
  const keys = [...new Set(only.length > 0 ? only : added)];
  const problems = [];

  if (keys.length === 0) {
    problems.push("This branch adds no registry, so write the keys of the ones to index.");
  }
  for (const key of keys) {
    if (!listed.has(key)) problems.push(`${key} is not in the directory: is that its key?`);
    else if (!/^[a-z0-9][a-z0-9._-]*$/.test(key)) problems.push(`${JSON.stringify(key)} can't be used as a key here.`);
  }
  const left = added.filter((key) => !keys.includes(key) && !hasData(key));
  if (left.length > 0) {
    problems.push(`This branch also adds ${left.join(", ")}, without data. Add it to the keys, or leave them blank to index every new one.`);
  }
  return { keys, problems };
}

/** public/directory.json as it was in a commit. */
export function directoryAt(commit) {
  const options = { cwd: WEB_DIR, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 };
  return JSON.parse(execFileSync("git", ["show", `${commit}:./public/directory.json`], options)).registries;
}

async function main() {
  const flag = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? "";
  if (!flag("base")) {
    console.error("Usage: node scripts/plan-partial-index.mjs --base=commit [--only=key,key]");
    process.exit(1);
  }
  const { keys, problems } = planPartialIndex({
    only: flag("only").split(",").map((k) => k.trim()).filter(Boolean),
    before: directoryAt(flag("base")),
    after: await loadDirectory(),
    hasData: (key) => existsSync(join(REGISTRIES_DIR, `${key}.json`)),
  });
  if (problems.length > 0) {
    for (const problem of problems) console.error(problem);
    process.exit(1);
  }
  console.log(keys.join(","));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
