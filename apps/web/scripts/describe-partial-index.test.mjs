import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { describePartialIndex } from "./describe-partial-index.mjs";

const view = (items, over = {}) => ({ resolvable: true, items, ...over });
const item = (name, resolution) => ({ name, type: "registry:ui", ...(resolution ? { resolution } : {}) });
const run = (registries, base = "main") =>
  describePartialIndex({ base, url: "https://github.com/o/r/actions/runs/1", registries });

describe("describePartialIndex", () => {
  it("counts what each registry had, has and changed", () => {
    const before = view([item("a"), item("b"), item("c")]);
    const after = view([item("a"), item("b", "gated"), item("d")]);
    const { changed, title, body } = run([{ key: "alpha", status: "ok", before, after }]);
    assert.equal(changed, true);
    assert.equal(title, "Index alpha");
    assert.match(body, /\| `alpha` \| 3: 3 free \| 3: 2 free, 1 premium \| 1 new, 1 removed, 1 now premium \|/);
  });

  it("says when a registry had no data", () => {
    const { body } = run([{ key: "alpha", status: "ok", before: null, after: view([item("a")]) }]);
    assert.match(body, /\| No data yet \| 1: 1 free \| New registry \|/);
  });

  it("reads unmarked items of a registry that served nothing as not confirmed", () => {
    const before = view([item("a")], { resolvable: false });
    const { body } = run([{ key: "alpha", status: "ok", before, after: view([item("a")]) }]);
    assert.match(body, /1: 1 not confirmed \| 1: 1 free \| 1 now free/);
  });

  it("reports no change when no registry changed", () => {
    const same = view([item("a")]);
    assert.equal(run([{ key: "alpha", status: "ok", before: same, after: same }]).changed, false);
  });

  it("points at a registry that shrank or didn't answer", () => {
    const before = view([item("a"), item("b"), item("c")]);
    const { body } = run([
      { key: "alpha", status: "ok", before, after: view([item("a")]) },
      { key: "beta", status: "reused", before, after: before },
    ]);
    assert.match(body, /`alpha` lost more than half/);
    assert.match(body, /`beta` didn't answer/);
  });

  it("lets nothing a registry wrote into the text", () => {
    const hostile = "@everyone [x](https://evil.example) `|` <img> #1 ::error::";
    const after = view(
      [{ ...item(hostile), description: hostile, type: hostile }, item("toString", hostile)],
      { entry: hostile, indexUrl: "https://evil.example" }
    );
    const { title, body } = run([{ key: "alpha", status: "ok", before: null, after, error: hostile }]);
    for (const piece of ["everyone", "evil", "<img>", "#1", "::"]) {
      assert.ok(!title.includes(piece) && !body.includes(piece), piece);
    }
  });

  it("tells a branch from main", () => {
    const registries = [{ key: "alpha", status: "ok", before: null, after: view([item("a")]) }];
    assert.match(run(registries).body, /Approve workflows to run/);
    assert.match(run(registries, "admit-batch").body, /not on the site yet/);
  });
});
