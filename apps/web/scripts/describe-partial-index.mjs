// Writes the title and text of the pull request that the "Index registries"
// workflow opens to main: the branch it ran on, plus the data it indexed.
//
//   node scripts/describe-partial-index.mjs --only=key,key --base=<commit> --run=<url>
//
// <commit> is where the branch left main, so the text says what main gains, not
// what this run added to the branch. Prints { carries, title, body } as JSON:
//
//   data    the run brought something new, to commit on top of the branch
//   batch   it brought nothing new, but the branch holds changes main lacks
//   nothing there is no pull request to open. The manifest's date and the
//           home's "updated 3d ago" move on every run and don't count
//
// The text is public and what a registry serves is written by its author, so
// only names from our directory, our keys and numbers we counted go in. Never an
// item's name, a description, a link or an error from a registry.

import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { DATA_DIR, WEB_DIR, loadDirectory, readJsonFile, registryKey } from "./lib/data-io.mjs";
import { directoryAt, directoryChanges } from "./plan-partial-index.mjs";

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

// A name reaches the directory from a form, so one that could be read as a
// link, a mention or markup is replaced by its key.
function nameOf(entry) {
  const plainName = /^[\p{L}\p{N}][\p{L}\p{N} .&+'’()/-]{0,59}$/u.test(entry.name) && !/www\.|\/\//i.test(entry.name);
  return plainName ? entry.name : code(registryKey(entry));
}

const few = (words, many) => (words.length <= 4 ? list(words) : many);

/**
 * @param {object} run
 * @param {string} run.url      the workflow run
 * @param {string[]} run.only   the keys that were indexed
 * @param {boolean} run.fresh   whether the run brought data the branch lacked
 * @param {{ added: object[], edited: object[], removed: object[] }} run.directory  entries, against main
 * @param {number} run.others   changed files that are neither data nor the directory
 * @param {Array<{ entry: object, status: string, before: object | null, after: object }>} run.registries
 *   every registry whose data the pull request may change, with its directory
 *   entry; `before` is main's
 */
export function describePartialIndex({ url, only, fresh, directory, others, registries }) {
  const rows = registries.map(({ entry, status, before, after }) => ({
    key: registryKey(entry),
    name: nameOf(entry),
    status,
    same: JSON.stringify(before) === JSON.stringify(after),
    was: availability(before),
    is: availability(after),
  }));
  const { added, edited, removed } = directory;
  const addedKeys = new Set(added.map(registryKey));
  const refreshed = rows.filter((row) => !row.same && !addedKeys.has(row.key));
  const carries = fresh
    ? "data"
    : others + added.length + edited.length + removed.length + refreshed.length > 0
      ? "batch"
      : "nothing";

  const registriesWord = (n) => `${n} ${n === 1 ? "registry" : "registries"}`;
  const title =
    added.length > 0
      ? `Admit ${few(added.map(nameOf), registriesWord(added.length))}`
      : edited.length > 0
        ? `Update ${few(edited.map(nameOf), registriesWord(edited.length))}`
        : `Index ${few(rows.filter((row) => only.includes(row.key)).map((row) => row.name), registriesWord(only.length))}`;

  const items = rows.filter((row) => addedKeys.has(row.key)).reduce((sum, row) => sum + row.is.size, 0);
  const lead = [
    added.length > 0 &&
      `**${list(added.map(nameOf))} ${added.length === 1 ? "joins" : "join"} the directory,** with ${plain.format(items)} ${items === 1 ? "item" : "items"}.`,
    edited.length > 0 && `The listing of ${list(edited.map(nameOf))} changes.`,
    removed.length > 0 && `${list(removed.map(nameOf))} ${removed.length === 1 ? "leaves" : "leave"} the directory.`,
    refreshed.length > 0 &&
      `The site will show what ${list(refreshed.map((row) => row.name))} ${refreshed.length === 1 ? "serves" : "serve"} today.`,
  ].filter(Boolean);

  const shrunk = rows.filter((row) => row.was.size > 0 && row.is.size < row.was.size / 2);
  const silent = rows.filter((row) => row.status !== "ok");
  const look = [
    shrunk.length > 0 &&
      `${list(shrunk.map((row) => row.name))} lost more than half of its components. Open its site before merging.`,
    silent.length > 0 &&
      `${list(silent.map((row) => row.name))} didn't answer, so its data is the earlier one.`,
    others > 0 &&
      `the branch also changes ${others} other ${others === 1 ? "file" : "files"}, which this text doesn't describe. Read ${others === 1 ? "it" : "them"} in **Files changed**.`,
  ].filter(Boolean);

  const body = `${lead.length > 0 ? lead.join(" ") : "Nothing changes in what the registries show."}

| Registry | Before | After | What changed |
|---|---|---|---|
${rows.map((row) => `| ${row.name} | ${countText(row.was)} | ${countText(row.is)} | ${changeText(row.was, row.is, row.same)} |`).join("\n")}

**Look at:** ${look.length > 0 ? look.join(" ") : "whether these numbers make sense for each registry."}

**Before merging:** press **Approve workflows to run** below, so the checks start. GitHub waits for a person when a workflow opens the pull request.

**After merging:** visitors see it with the next Promote in Vercel.

<details>
<summary>Technical notes</summary>

Opened by the "Index registries" workflow, in [this run](${url}), which indexed ${list(only.map(code))}. Stars, demo links and the daily snapshot come from a full index.

</details>
`;

  return { carries, title, body };
}

function git(...args) {
  const options = { cwd: WEB_DIR, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] };
  return execFileSync("git", args, options);
}

function dataAt(commit, key) {
  try {
    return JSON.parse(git("show", `${commit}:./data/registries/${key}.json`));
  } catch {
    return null; // not in that commit: a registry without data yet
  }
}

function flag(name) {
  const arg = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (!arg) {
    console.error("Usage: node scripts/describe-partial-index.mjs --only=key,key --base=commit --run=url");
    process.exit(1);
  }
  return arg.slice(name.length + 3);
}

async function main() {
  const only = [...new Set(flag("only").split(",").map((k) => k.trim()).filter(Boolean))];
  const base = flag("base");
  const manifest = await readJsonFile(join(DATA_DIR, "manifest.json"));
  const records = new Map(manifest.registries.map((r) => [r.key, r]));

  // What the branch already changed, before this run touched the data.
  const files = git("diff", "--name-only", "--no-renames", "-z", base, "HEAD").split("\0").filter(Boolean);
  const data = "apps/web/data/";
  const carried = files
    .filter((path) => path.startsWith(`${data}registries/`))
    .map((path) => path.slice(`${data}registries/`.length, -".json".length));
  const others = files.filter((path) => !path.startsWith(data) && path !== "apps/web/public/directory.json").length;

  const listed = await loadDirectory();
  const directory = directoryChanges(directoryAt(base), listed);
  const entries = new Map(listed.map((entry) => [registryKey(entry), entry]));

  const registries = await Promise.all(
    [...new Set([...only, ...carried])]
      .filter((key) => records.has(key) && entries.has(key))
      .map(async (key) => ({
        entry: entries.get(key),
        status: records.get(key).status,
        before: dataAt(base, key),
        after: await readJsonFile(join(DATA_DIR, "registries", `${key}.json`)),
      }))
  );
  const fresh = registries.some(
    ({ entry, after }) =>
      only.includes(registryKey(entry)) &&
      JSON.stringify(dataAt("HEAD", registryKey(entry))) !== JSON.stringify(after)
  );
  console.log(JSON.stringify(describePartialIndex({ url: flag("run"), only, fresh, directory, others, registries })));
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
