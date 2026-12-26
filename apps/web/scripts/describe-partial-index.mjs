// Writes the title and text of the pull request that carries a partial index,
// for the "Index registries" workflow.
//
//   node scripts/describe-partial-index.mjs --only=key,key --base=main --run=<url>
//
// Prints { changed, title, body } as JSON. `changed` is false when none of the
// registries serves anything new, and then there is no pull request to open:
// the manifest's date and the home's "updated 3d ago" move on every run.
//
// The text is public and what a registry serves is written by its author, so
// only our keys and numbers we counted go in. Never an item's name, a
// description, a link or an error from a registry.

import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { DATA_DIR, REGISTRIES_DIR, WEB_DIR, readJsonFile } from "./lib/data-io.mjs";

// Same reading as the site: an item with no verdict in a registry that served
// nothing was never confirmed.
function availability(view) {
  const items = new Map();
  for (const item of view?.items ?? []) {
    const verdict = item.resolution ?? (view.resolvable === false ? "unverified" : null);
    items.set(item.name, !verdict ? "free" : verdict === "gated" ? "premium" : "unconfirmed");
  }
  return items;
}

const plain = new Intl.NumberFormat("en-US");

function countText(items) {
  if (items.size === 0) return "No data yet";
  const count = (kind) => [...items.values()].filter((v) => v === kind).length;
  const parts = [
    [count("free"), "free"],
    [count("premium"), "premium"],
    [count("unconfirmed"), "not confirmed"],
  ].filter(([n]) => n > 0);
  return `${plain.format(items.size)}: ${parts.map(([n, label]) => `${plain.format(n)} ${label}`).join(", ")}`;
}

function changeText(before, after, sameData) {
  if (before.size === 0) return "New registry";
  const added = [...after.keys()].filter((name) => !before.has(name)).length;
  const removed = [...before.keys()].filter((name) => !after.has(name)).length;
  const became = (kind) =>
    [...after].filter(([name, now]) => now === kind && before.has(name) && before.get(name) !== kind).length;
  const parts = [
    [added, "new"],
    [removed, "removed"],
    [became("free"), "now free"],
    [became("premium"), "now premium"],
    [became("unconfirmed"), "no longer confirmed"],
  ].filter(([n]) => n > 0);
  if (parts.length > 0) return parts.map(([n, label]) => `${plain.format(n)} ${label}`).join(", ");
  return sameData ? "Nothing" : "Only details";
}

const code = (text) => `\`${text}\``;

function list(words) {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;
}

/**
 * @param {object} run
 * @param {string} run.base  the branch the pull request goes to
 * @param {string} run.url   the workflow run
 * @param {Array<{ key: string, status: string, before: object | null, after: object }>} run.registries
 */
export function describePartialIndex({ base, url, registries }) {
  const rows = registries.map(({ key, status, before, after }) => {
    const was = availability(before);
    const is = availability(after);
    const same = JSON.stringify(before) === JSON.stringify(after);
    return { key, status, same, was, is };
  });

  const keys = rows.map((row) => row.key);
  const one = rows.length === 1;
  const title = rows.length <= 3 ? `Index ${list(keys)}` : `Index ${rows.length} registries`;

  const shrunk = rows.filter((row) => row.was.size > 0 && row.is.size < row.was.size / 2);
  const silent = rows.filter((row) => row.status !== "ok");
  const look = [
    shrunk.length > 0 &&
      `${list(shrunk.map((row) => code(row.key)))} lost more than half of its components. Open its site before merging.`,
    silent.length > 0 &&
      `${list(silent.map((row) => code(row.key)))} didn't answer, so it keeps its earlier data.`,
  ].filter(Boolean);

  const intoMain = base === "main";
  const body = `**The site will show what ${one ? "this registry serves" : `these ${rows.length} registries serve`} today.** Nothing else changes.

| Registry | Before | After | What changed |
|---|---|---|---|
${rows.map((row) => `| ${code(row.key)} | ${countText(row.was)} | ${countText(row.is)} | ${changeText(row.was, row.is, row.same)} |`).join("\n")}

**Look at:** ${look.length > 0 ? look.join(" ") : "whether these numbers make sense for each registry."}

**Before merging:** ${
    intoMain
      ? "press **Approve workflows to run** below, so the checks start. GitHub waits for a person when a workflow opens the pull request."
      : `nothing to press. The checks run on the pull request of ${code(base)}, once this is in it.`
  }

**After merging:** ${
    intoMain
      ? "visitors see it with the next Promote in Vercel."
      : `the data is in ${code(base)}, not on the site yet.`
  }

<details>
<summary>Technical notes</summary>

Opened by the "Index registries" workflow, in [this run](${url}). It holds only the data of ${list(keys.map(code))}, the manifest and the home's groupings. Stars, demo links and the daily snapshot come from a full index.

</details>
`;

  return { changed: rows.some((row) => !row.same), title, body };
}

function committed(path) {
  try {
    const options = { cwd: WEB_DIR, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] };
    return JSON.parse(execFileSync("git", ["show", `HEAD:./data/${path}`], options));
  } catch {
    return null; // not in the last commit: a registry without data yet
  }
}

function flag(name) {
  const arg = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (!arg) {
    console.error("Usage: node scripts/describe-partial-index.mjs --only=key,key --base=branch --run=url");
    process.exit(1);
  }
  return arg.slice(name.length + 3);
}

async function main() {
  const keys = [...new Set(flag("only").split(",").map((k) => k.trim()).filter(Boolean))];
  const manifest = await readJsonFile(join(DATA_DIR, "manifest.json"));
  const registries = await Promise.all(
    keys.map(async (key) => ({
      key,
      status: manifest.registries.find((r) => r.key === key).status,
      before: committed(`registries/${key}.json`),
      after: await readJsonFile(join(REGISTRIES_DIR, `${key}.json`)),
    }))
  );
  console.log(JSON.stringify(describePartialIndex({ base: flag("base"), url: flag("run"), registries })));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
