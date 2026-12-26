// Run with: pnpm test

import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { namesFrom } from "./namespaces.mjs";

describe("namesFrom", () => {
  it("keeps each name once, in lower case and in order", () => {
    const index = [{ name: "@Beta" }, { name: "@acme" }, { name: "@beta" }];
    assert.deepEqual(namesFrom(index), ["@acme", "@beta"]);
  });

  it("refuses an answer that is not the index, so the last good list stays", () => {
    for (const answer of [undefined, null, {}, [], "html", [{ name: 5 }, null, { name: "acme" }]]) {
      assert.equal(namesFrom(answer), null);
    }
  });
});
