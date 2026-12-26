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
// The text asks for a decision, so it opens with the question, has a button for
// each registry's site and leaves the rest folded. It is public, and what a
// registry serves is written by its author, so only four things go in: names
// from our directory, our keys, numbers we counted, and the links of the
// directory entry somebody reviewed. Never an item's name, a type we don't know,
// a description or an error from a registry.
//
// `body` holds MERGE_SPOT where the merge button goes, because its link needs
// the pull request's number. The workflow puts `button` there once it is open.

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
const amount = (n, one, many) => `${plain.format(n)} ${n === 1 ? one : many}`;

// The item types a person would name. The rest (helpers, internals, a type
// somebody made up) are counted as "more".
const KINDS = {
  "registry:ui": ["component", "components"],
  "registry:component": ["component", "components"],
  "registry:block": ["block", "blocks"],
  "registry:page": ["page", "pages"],
  "registry:theme": ["theme", "themes"],
  "registry:style": ["style", "styles"],
  "registry:font": ["font", "fonts"],
  "registry:hook": ["hook", "hooks"],
  "registry:example": ["example", "examples"],
  "registry:file": ["file", "files"],
};

function contentText(view) {
  const items = view?.items ?? [];
  const counts = new Map();
  for (const { type } of items) {
    const kind = Object.hasOwn(KINDS, type) ? KINDS[type] : null;
    if (kind) counts.set(kind[1], { kind, n: (counts.get(kind[1])?.n ?? 0) + 1 });
  }
  const top = [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 3);
  if (top.length === 0) return amount(items.length, "item", "items");
  const more = items.length - top.reduce((sum, { n }) => sum + n, 0);
  return [...top.map(({ kind, n }) => amount(n, ...kind)), more > 0 && `${plain.format(more)} more`]
    .filter(Boolean)
    .join(", ");
}

function accessText(items) {
  const parts = ["free", "premium", "unconfirmed"]
    .map((kind) => [kind, [...items.values()].filter((v) => v === kind).length])
    .filter(([, n]) => n > 0);
  const label = { free: "Free", premium: "Premium", unconfirmed: "Not confirmed" };
  if (parts.length === 1) return label[parts[0][0]];
  return parts.map(([kind, n]) => `${plain.format(n)} ${label[kind]}`).join(", ");
}

function changeText(before, after) {
  const added = [...after.keys()].filter((name) => !before.has(name)).length;
  const removed = [...before.keys()].filter((name) => !after.has(name)).length;
  const became = (kind) =>
    [...after].filter(([name, now]) => now === kind && before.has(name) && before.get(name) !== kind).length;
  return [
    [added, "new"],
    [removed, "removed"],
    [became("free"), "now Free"],
    [became("premium"), "now Premium"],
    [became("unconfirmed"), "no longer confirmed"],
  ]
    .filter(([n]) => n > 0)
    .map(([n, label]) => `${plain.format(n)} ${label}`)
    .join(", ");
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

const escaped = (text) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

// Kept in this repository, so the text depends on nobody else's service.
const ASSETS = "https://raw.githubusercontent.com/rbadillap/registry.directory/assign-pr/.github/assets";

function button(kind, alt, href) {
  const image = `<source media="(prefers-color-scheme: dark)" srcset="${ASSETS}/button-${kind}-dark.svg"><img src="${ASSETS}/button-${kind}-light.svg" alt="${escaped(alt)}">`;
  return `<a href="${escaped(href)}"><picture>${image}</picture></a>`;
}

// Written back from its parts, and only when every character is a plain one: a
// "|" or a "<" would break out of the table.
function siteOf(entry) {
  let url;
  try {
    url = new URL(entry.url);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  return /^https:\/\/[a-z0-9.-]+\.[a-z0-9-]+\/[A-Za-z0-9._~/?#=&%+,;:@!-]*$/.test(url.href) ? url.href : null;
}

function avatarOf(entry) {
  const login = /^https:\/\/github\.com\/([A-Za-z0-9-]{1,39})\.png$/.exec(entry.github_profile ?? "")?.[1];
  return login
    ? `<img src="https://github.com/${login}.png?size=40" width="20" height="20" align="top" alt=""> `
    : "";
}

export const MERGE_SPOT = "<!-- merge -->";
const MOST_ROWS = 40; // GitHub cuts a text at 65,536 characters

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
  const { added, edited, removed } = directory;
  const addedKeys = new Set(added.map(registryKey));
  const editedKeys = new Set(edited.map(registryKey));
  const indexed = registries.map(({ entry, status, before, after }) => ({
    entry,
    key: registryKey(entry),
    name: nameOf(entry),
    status,
    after,
    same: JSON.stringify(before) === JSON.stringify(after),
    was: availability(before),
    is: availability(after),
  }));
  const joins = indexed.filter((row) => addedKeys.has(row.key));
  const refreshed = indexed.filter((row) => !row.same && !addedKeys.has(row.key));
  const updates = new Set([...editedKeys, ...refreshed.map((row) => row.key)]).size;
  const carries = fresh ? "data" : others + added.length + updates + removed.length > 0 ? "batch" : "nothing";

  const registriesWord = (n) => amount(n, "registry", "registries");
  const title =
    added.length > 0
      ? `Admit ${few(added.map(nameOf), registriesWord(added.length))}`
      : edited.length > 0
        ? `Update ${few(edited.map(nameOf), registriesWord(edited.length))}`
        : `Index ${few(indexed.filter((row) => only.includes(row.key)).map((row) => row.name), registriesWord(only.length))}`;

  const row = (entry, what, access) => {
    const site = siteOf(entry);
    const open = site ? button("open", `Open ${nameOf(entry).replaceAll("`", "")}`, site) : "";
    return `| ${avatarOf(entry)}**${nameOf(entry)}** | ${what} | ${access} | ${open} |`;
  };
  const onlyJoins = updates + removed.length === 0 && added.length > 0;
  const shown = new Set(indexed.map(({ key }) => key));
  const rows = [
    ...joins.map((r) => row(r.entry, `${onlyJoins ? "" : "New: "}${contentText(r.after)}`, accessText(r.is))),
    ...indexed
      .filter((r) => !addedKeys.has(r.key))
      .map((r) => {
        const changes = [changeText(r.was, r.is), editedKeys.has(r.key) && "new listing"].filter(Boolean).join(", ");
        return row(r.entry, changes || (r.same ? "No changes" : "Only details"), accessText(r.is));
      }),
    ...edited.filter((entry) => !shown.has(registryKey(entry))).map((entry) => row(entry, "New listing", "")),
    ...removed.map((entry) => row(entry, "Leaves the directory", "")),
  ];

  const changing = [...added, ...edited, ...refreshed.map((r) => r.entry), ...removed];
  const one = new Set(changing.map(registryKey)).size === 1 ? nameOf(changing[0]) : null;
  const kinds = [
    [added.length, "to join", one ? `${one} is ready to join. Let it in?` : `${registriesWord(added.length)} are ready to join. Let them in?`],
    [updates, "to update", one ? `${one} has changes. Update it?` : `${registriesWord(updates)} have changes. Update them?`],
    [removed.length, "to remove", one ? `${one} leaves the directory. Remove it?` : `${registriesWord(removed.length)} leave the directory. Remove them?`],
  ].filter(([n]) => n > 0);
  const question =
    kinds.length === 0
      ? `This branch changes ${amount(others, "file", "files")} and no registry. Merge it?`
      : kinds.length === 1
        ? kinds[0][2]
        : `${list(kinds.map(([n, what], i) => (i === 0 ? `${registriesWord(n)} ${what}` : `${n} ${what}`)))}. Go ahead?`;

  const free = onlyJoins && joins.length > 0 && joins.every((r) => [...r.is.values()].every((v) => v === "free"));
  const todo = `Open ${one ? "it if you want to see it" : "any you want to see"}, then **merge**.${free ? ` Everything in ${one ? "it" : "them"} is free.` : ""}`;

  const shrunk = indexed.filter((r) => r.was.size > 0 && r.is.size < r.was.size / 2);
  const silent = indexed.filter((r) => r.status !== "ok");
  const look = [
    shrunk.length > 0 && `${list(shrunk.map((r) => r.name))} lost more than half of what it had. Open its site before merging.`,
    silent.length > 0 && `${list(silent.map((r) => r.name))} didn't answer, so its data is the earlier one.`,
    others > 0 &&
      `The branch also changes ${amount(others, "other file", "other files")} that this text doesn't describe. Read ${others === 1 ? "it" : "them"} in **Files changed**.`,
  ].filter(Boolean);

  const table = `| Registry | ${onlyJoins ? "What it brings" : "What changes"} | Access | |
|:---|:---|:---|:---|
${rows.slice(0, MOST_ROWS).join("\n")}
${rows.length > MOST_ROWS ? `\nAnd ${rows.length - MOST_ROWS} more, named in the technical notes.\n` : ""}`;

  const items = joins.reduce((sum, r) => sum + r.is.size, 0);
  const body = `### ${question}

${rows.length > 0 ? `${todo}\n\n` : ""}${MERGE_SPOT}

GitHub asks for two things on the way: **Approve workflows to run**, so the checks start, and **Merge without waiting for requirements to be met**. Then press **Squash and merge**.
${look.length > 0 ? `\n> [!WARNING]\n${look.map((line) => `> ${line}`).join("\n>\n")}\n` : ""}
${rows.length > 0 ? `${table}\n` : ""}The site changes when you publish, not when you merge.

<details>
<summary>Technical notes</summary>

Opened by the "Index registries" workflow, in [this run](${url}), which indexed ${list(only.map(code))}${items > 0 ? `. The new ones hold ${amount(items, "item", "items")}` : ""}. Stars, demo links and the daily snapshot come from a full index.

</details>
`;

  return { carries, title, body, button: button("merge", "Merge", "PULL_REQUEST?panel=mergeStatus") };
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
