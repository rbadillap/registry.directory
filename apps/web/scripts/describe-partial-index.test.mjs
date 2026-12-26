import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { MERGE_SPOT, describePartialIndex } from "./describe-partial-index.mjs";

const view = (items, over = {}) => ({ resolvable: true, items, ...over });
const item = (name, resolution) => ({ name, type: "registry:ui", ...(resolution ? { resolution } : {}) });
const entry = (key, name = key) => ({ name, namespace: `@${key}`, url: "https://e.example" });
const nothing = { added: [], edited: [], removed: [] };
const run = (registries, over = {}) =>
  describePartialIndex({
    url: "https://github.com/o/r/actions/runs/1",
    only: registries.map((r) => r.entry.namespace.slice(1)),
    fresh: true,
    directory: nothing,
    others: 0,
    registries,
    ...over,
  });
const fresh = (key, size) => ({
  entry: entry(key),
  status: "ok",
  before: null,
  after: view(Array.from({ length: size }, (_, i) => item(`i${i}`))),
});

describe("describePartialIndex", () => {
  it("asks whether to let the new ones in, with a row for each", () => {
    const alpha = { ...entry("alpha", "Alpha UI"), url: "https://alpha.example", github_profile: "https://github.com/alpha-co.png" };
    const directory = { ...nothing, added: [alpha, entry("beta", "Beta's Design")] };
    const { carries, title, body } = run([{ ...fresh("alpha", 1200), entry: alpha }, { ...fresh("beta", 1), entry: entry("beta", "Beta's Design") }], { directory });
    assert.equal(carries, "data");
    assert.equal(title, "Admit Alpha UI and Beta's Design");
    assert.match(body, /^### 2 registries are ready to join\. Let them in\?\n/);
    assert.match(body, /then \*\*merge\*\*\. Everything in them is free\./);
    assert.match(body, /\| <img src="https:\/\/github\.com\/alpha-co\.png\?size=40"[^>]*> \*\*Alpha UI\*\* \| 1,200 components \| Free \| <a href="https:\/\/alpha\.example\/">/);
    assert.match(body, /\| \*\*Beta's Design\*\* \| 1 component \| Free \|/);
    assert.match(body, /The new ones hold 1,201 items/);
  });

  it("speaks of a single one by its name", () => {
    const { body } = run([fresh("alpha", 2)], { directory: { ...nothing, added: [entry("alpha")] } });
    assert.match(body, /^### alpha is ready to join\. Let it in\?\n\nOpen it if you want to see it, then \*\*merge\*\*\. Everything in it is free\./);
  });

  it("counts by type, and never writes a type it doesn't know", () => {
    const types = ["ui", "component", "font", "font", "font", "hook", "hook", "file", "lib", "@everyone"];
    const after = view(types.map((type, i) => ({ name: `i${i}`, type: `registry:${type}` })));
    const { body } = run([{ entry: entry("alpha"), status: "ok", before: null, after }], { directory: { ...nothing, added: [entry("alpha")] } });
    assert.match(body, /\| 3 fonts, 2 components, 2 hooks, 3 more \|/);
    assert.ok(!body.includes("everyone"));
  });

  it("says what is Premium instead of free", () => {
    const after = view([item("a"), item("b", "gated"), item("c", "gated")]);
    const { body } = run([{ entry: entry("alpha"), status: "ok", before: null, after }], { directory: { ...nothing, added: [entry("alpha")] } });
    assert.match(body, /\| 1 Free, 2 Premium \|/);
    assert.doesNotMatch(body, /is free/);
  });

  it("asks to update the ones already listed", () => {
    const before = view([item("a"), item("b"), item("c")]);
    const after = view([item("a"), item("b", "gated"), item("d")]);
    const { title, body } = run([{ entry: entry("alpha"), status: "ok", before, after }]);
    assert.equal(title, "Index alpha");
    assert.match(body, /^### alpha has changes\. Update it\?/);
    assert.match(body, /\| \*\*alpha\*\* \| 1 new, 1 removed, 1 now Premium \| 2 Free, 1 Premium \|/);
  });

  it("adds up a branch that does several things", () => {
    const same = view([item("a")]);
    const directory = { added: [entry("new")], edited: [entry("alpha", "Alpha UI")], removed: [entry("beta", "Beta")] };
    const { body } = run([fresh("new", 1), { entry: entry("alpha", "Alpha UI"), status: "ok", before: same, after: same }], { directory, others: 2 });
    assert.match(body, /^### 1 registry to join, 1 to update and 1 to remove\. Go ahead\?/);
    assert.match(body, /\*\*new\*\* \| New: 1 component \|/);
    assert.match(body, /\*\*Alpha UI\*\* \| new listing \|/);
    assert.match(body, /\*\*Beta\*\* \| Leaves the directory \|/);
    assert.match(body, /> \[!WARNING\]\n> The branch also changes 2 other files/);
  });

  it("asks about a branch that touches no registry", () => {
    const same = view([item("a")]);
    const { carries, body } = run([{ entry: entry("alpha"), status: "ok", before: same, after: same }], { fresh: false, others: 1 });
    assert.equal(carries, "batch");
    assert.match(body, /^### This branch changes 1 file and no registry\. Merge it\?/);
  });

  it("tells a run with news from a branch that already holds everything", () => {
    const directory = { ...nothing, added: [entry("alpha")] };
    const same = view([item("a")]);
    assert.equal(run([fresh("alpha", 2)], { directory, fresh: false }).carries, "batch");
    assert.equal(run([fresh("alpha", 2)], { fresh: false }).carries, "batch");
    assert.equal(run([{ entry: entry("alpha"), status: "ok", before: same, after: same }], { fresh: false }).carries, "nothing");
  });

  it("reads unmarked items of a registry that served nothing as not confirmed", () => {
    const before = view([item("a")], { resolvable: false });
    const { body } = run([{ entry: entry("alpha"), status: "ok", before, after: view([item("a")]) }]);
    assert.match(body, /\| 1 now Free \| Free \|/);
  });

  it("warns about a registry that shrank or didn't answer", () => {
    const before = view([item("a"), item("b"), item("c")]);
    const { body } = run([
      { entry: entry("alpha"), status: "ok", before, after: view([item("a")]) },
      { entry: entry("beta"), status: "reused", before, after: before },
    ]);
    assert.match(body, /> alpha lost more than half/);
    assert.match(body, /> beta didn't answer/);
    assert.match(body, /\*\*beta\*\* \| No changes \|/);
  });

  it("leaves one spot for the merge button, and links it to the panel", () => {
    const { body, button } = run([fresh("alpha", 1)], { directory: { ...nothing, added: [entry("alpha")] } });
    assert.equal(body.split(MERGE_SPOT).length, 2);
    assert.match(button, /^<a href="PULL_REQUEST\?panel=mergeStatus">/);
    assert.ok(!button.includes("\n"));
  });

  it("stays under GitHub's limit however many there are", () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ ...entry(`key${i}`), github_profile: "https://github.com/some-long-owner-name.png" }));
    const { body } = run(many.map((e) => ({ ...fresh("x", 3), entry: e })), { directory: { ...nothing, added: many } });
    assert.match(body, /And 160 more/);
    assert.ok(body.length < 60_000, String(body.length));
  });

  it("links only to a plain https address, and to avatars on GitHub", () => {
    const bad = [
      "http://a.example/", "javascript:alert(1)", "https://user:pw@a.example/", "https://a.example/|x",
      "https://localhost/", "not a url", "https://a.example:8443/", "https://a.example/(x)",
    ];
    for (const url of bad) {
      const e = { ...entry("alpha"), url, github_profile: "https://evil.example/x.png" };
      const { body } = run([{ ...fresh("alpha", 1), entry: e }], { directory: { ...nothing, added: [e] } });
      assert.ok(!body.includes("<a href"), url);
      assert.ok(!body.includes("evil"), url);
    }
  });

  it("lets nothing a registry wrote into the text", () => {
    const hostile = "@everyone [x](https://evil.example) `|` <img> #1 ::error::";
    const after = view(
      [{ ...item(hostile), description: hostile, type: hostile }, item("toString", hostile)],
      { entry: hostile, indexUrl: "https://evil.example" }
    );
    // The name comes from our directory, but it was typed in a form.
    const directory = {
      added: [entry("alpha", hostile)],
      edited: [entry("beta", "www.evil.example"), entry("gamma", "Two\nlines everyone")],
      removed: [entry("delta", hostile)],
    };
    const { title, body } = run([{ entry: entry("alpha", hostile), status: "ok", before: null, after, error: hostile }], { directory });
    assert.equal(title, "Admit `alpha`");
    for (const piece of ["everyone", "evil", "<img>", "#1", "::"]) {
      assert.ok(!title.includes(piece) && !body.includes(piece), piece);
    }
  });
});
