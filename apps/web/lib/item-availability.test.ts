// What a card, an item page and a registry page say about who can install an
// item. The rule under test: nothing shown means the origin served it.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import { itemAvailability, needsAccess, summarizeAvailability } from "./item-availability.ts"
import { markUnprobed } from "./registry-data.ts"

describe("itemAvailability", () => {
  it("says nothing about an item the origin served", () => {
    assert.equal(itemAvailability({}), undefined)
  })

  it("trusts the probe over the author on whether an item is open", () => {
    assert.equal(itemAvailability({ access: "license" }), undefined)
    assert.equal(itemAvailability({ resolution: "gone", access: "license" }), "gone")
  })

  it("trusts the author on what a closed item asks for", () => {
    assert.equal(itemAvailability({ resolution: "gated", access: "account" }), "account")
    assert.equal(itemAvailability({ resolution: "gated", access: "license" }), "license")
    assert.equal(itemAvailability({ resolution: "unverified", access: "license" }), "license")
  })

  it("does not guess when the author doesn't say", () => {
    assert.equal(itemAvailability({ resolution: "gated" }), "gated")
    assert.equal(itemAvailability({ resolution: "unverified" }), "unverified")
    assert.equal(needsAccess("unverified"), false)
  })
})

describe("summarizeAvailability", () => {
  it("counts open, closed and unchecked items, and leaves the ones that are gone out", () => {
    assert.deepEqual(
      summarizeAvailability([{}, { resolution: "gated" }, { resolution: "gone" }, { resolution: "unverified" }]),
      { total: 4, open: 1, closed: 1, unverified: 1, ask: "gated" }
    )
  })

  it("names what is asked for only when every closed item agrees", () => {
    const license = { resolution: "gated", access: "license" } as const
    const account = { resolution: "gated", access: "account" } as const
    assert.equal(summarizeAvailability([license, license]).ask, "license")
    assert.equal(summarizeAvailability([account]).ask, "account")
    assert.equal(summarizeAvailability([license, account]).ask, "gated")
    assert.equal(summarizeAvailability([license, { resolution: "gated" }]).ask, "gated")
  })
})

describe("markUnprobed", () => {
  const view = {
    key: "x", entry: "X", name: "x", homepage: "https://x.test",
    indexUrl: "https://x.test/r/registry.json", itemBase: "https://x.test/r",
  }

  it("never lets an item of a closed registry pass for an open one", () => {
    const items = [
      { name: "a", type: "registry:ui" as const },
      { name: "b", type: "registry:ui" as const, resolution: "gated" as const },
    ]
    assert.deepEqual(
      markUnprobed({ ...view, resolvable: false, items }).items.map((i) => i.resolution),
      ["unverified", "gated"]
    )
  })

  it("leaves a registry that serves items as it is", () => {
    const open = { ...view, resolvable: true, items: [{ name: "a", type: "registry:ui" as const }] }
    assert.equal(markUnprobed(open), open)
  })
})
