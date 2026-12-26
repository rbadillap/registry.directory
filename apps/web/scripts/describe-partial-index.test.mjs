import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { describePartialIndex } from "./describe-partial-index.mjs";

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
  it("counts what each registry had, has and changed", () => {
    const before = view([item("a"), item("b"), item("c")]);
    const after = view([item("a"), item("b", "gated"), item("d")]);
    const { carries, title, body } = run([{ entry: entry("alpha"), status: "ok", before, after }]);
    assert.equal(carries, "data");
    assert.equal(title, "Index alpha");
    assert.match(body, /The site will show what alpha serves today/);
    assert.match(body, /\| alpha \| 3: 3 free \| 3: 2 free, 1 premium \| 1 new, 1 removed, 1 now premium \|/);
  });

  it("opens with the registries a batch adds, by name", () => {
    const directory = { ...nothing, added: [entry("alpha", "Alpha UI"), entry("beta", "Beta's Design")] };
    const { title, body } = run([fresh("alpha", 1200), fresh("beta", 1)], { directory });
    assert.equal(title, "Admit Alpha UI and Beta's Design");
    assert.match(body, /^\*\*Alpha UI and Beta's Design join the directory,\*\* with 1,201 items\./);
    assert.match(body, /\| No data yet \| 1: 1 free \| New registry \|/);
    assert.doesNotMatch(body, /The site will show/);
  });

  it("says what else the branch carries", () => {
    const directory = { added: [], edited: [entry("alpha", "Alpha UI")], removed: [entry("beta", "Beta")] };
    const same = view([item("a")]);
    const { title, body } = run([{ entry: entry("alpha"), status: "ok", before: same, after: same }], { directory, others: 2 });
    assert.equal(title, "Update Alpha UI");
    assert.match(body, /The listing of Alpha UI changes\. Beta leaves the directory\./);
    assert.match(body, /changes 2 other files/);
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
    assert.match(body, /1: 1 not confirmed \| 1: 1 free \| 1 now free/);
  });

  it("points at a registry that shrank or didn't answer", () => {
    const before = view([item("a"), item("b"), item("c")]);
    const { body } = run([
      { entry: entry("alpha"), status: "ok", before, after: view([item("a")]) },
      { entry: entry("beta"), status: "reused", before, after: before },
    ]);
    assert.match(body, /alpha lost more than half/);
    assert.match(body, /beta didn't answer/);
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
