import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { partialIndexProblems } from "./check-partial-index.mjs";

const alpha = { key: "alpha", items: 3, status: "ok" };
const beta = { key: "beta", items: 5, status: "ok" };
const before = { registries: [alpha, beta] };

const run = (over) =>
  partialIndexProblems({ only: ["alpha"], changed: [], before, after: before, ...over });

describe("partialIndexProblems", () => {
  it("accepts a run that only touched the registry it named", () => {
    const after = { registries: [{ ...alpha, items: 4 }, beta] };
    const changed = ["registries/alpha.json", "manifest.json", "collections.json"];
    assert.deepEqual(run({ after, changed }), []);
  });

  it("accepts a registry the manifest didn't have yet", () => {
    const after = { registries: [alpha, beta, { key: "gamma", items: 1, status: "ok" }] };
    assert.deepEqual(run({ only: ["gamma"], after, changed: ["registries/gamma.json"] }), []);
  });

  it("refuses another registry's view, and the files a partial run skips", () => {
    const changed = ["registries/beta.json", "github.json", "shipped.json"];
    assert.equal(run({ changed }).length, 3);
  });

  it("refuses a changed, added or dropped record of another registry", () => {
    const changedRecord = { registries: [alpha, { ...beta, items: 6 }] };
    const dropped = { registries: [alpha] };
    const added = { registries: [alpha, beta, { key: "gamma", items: 1, status: "ok" }] };
    for (const after of [changedRecord, dropped, added]) {
      assert.equal(run({ after }).length, 1);
    }
  });

  it("refuses a key that isn't in the directory", () => {
    assert.match(run({ only: ["typo"] })[0], /typo is not in the manifest/);
  });

  it("refuses a registry that couldn't be read at all", () => {
    const after = { registries: [{ ...alpha, status: "missing", error: "HTTP 404" }, beta] };
    assert.match(run({ after })[0], /HTTP 404/);
  });

  it("keeps a registry whose earlier copy was reused", () => {
    const after = { registries: [{ ...alpha, status: "reused", error: "HTTP 429" }, beta] };
    assert.deepEqual(run({ after }), []);
  });
});
