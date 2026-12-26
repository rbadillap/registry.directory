import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { directoryChanges, planPartialIndex } from "./plan-partial-index.mjs";

const entry = (key, over = {}) => ({ name: key.toUpperCase(), namespace: `@${key}`, url: "https://e.example", ...over });
const plan = (over) =>
  planPartialIndex({ only: [], before: [entry("old")], after: [entry("old"), entry("a"), entry("b")], hasData: () => false, ...over });

describe("directoryChanges", () => {
  it("tells added, edited and removed entries apart", () => {
    const changes = directoryChanges([entry("old"), entry("gone"), entry("same")], [entry("old", { name: "New" }), entry("same"), entry("a")]);
    assert.deepEqual(changes.added.map((e) => e.name), ["A"]);
    assert.deepEqual(changes.edited.map((e) => e.name), ["New"]);
    assert.deepEqual(changes.removed.map((e) => e.name), ["GONE"]);
  });
});

describe("planPartialIndex", () => {
  it("takes every registry the branch adds when none is named", () => {
    assert.deepEqual(plan({}), { keys: ["a", "b"], problems: [] });
  });

  it("indexes them again when they already have data", () => {
    assert.deepEqual(plan({ hasData: () => true }).keys, ["a", "b"]);
  });

  it("asks for keys when the branch adds nothing", () => {
    assert.match(plan({ after: [entry("old")] }).problems[0], /adds no registry/);
  });

  it("takes the named ones, once each", () => {
    assert.deepEqual(plan({ only: ["old", "old"], after: [entry("old")] }), { keys: ["old"], problems: [] });
  });

  it("stops when a new registry would reach main without data", () => {
    assert.match(plan({ only: ["a"] }).problems[0], /also adds b, without data/);
    assert.deepEqual(plan({ only: ["a"], hasData: (key) => key === "b" }).problems, []);
  });

  it("stops at a key that is not in the directory", () => {
    assert.match(plan({ only: ["nope", "a", "b"] }).problems[0], /nope is not in the directory/);
  });

  it("refuses a key that could be read as something else", () => {
    const after = [entry("old"), entry("../x")];
    assert.match(plan({ after }).problems[0], /can't be used/);
  });
});
