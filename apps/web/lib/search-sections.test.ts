// How a search separates what installs for anyone from what each registry
// gives access to on its own site.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import type { ItemAvailability } from "./item-availability.ts"
import type { IndexedItem } from "./items-index.ts"
import { sectionResults } from "./search-sections.ts"

const item = (registry: string, name: string, availability?: ItemAvailability): IndexedItem => ({
  name,
  type: "registry:block",
  description: "",
  categories: [],
  ...(availability ? { availability } : {}),
  registry: { name: registry, basePath: `/${registry}`, avatarUrl: null },
})

describe("sectionResults", () => {
  it("puts every result in one place, with the position the search gave it", () => {
    const sections = sectionResults([
      item("a", "one", "gated"),
      item("b", "two"),
      item("c", "three", "unverified"),
      item("c", "four", "gone"),
      item("a", "five"),
    ])
    assert.deepEqual(sections.open.map((r) => [r.item.name, r.position]), [["two", 1], ["five", 4]])
    assert.deepEqual(sections.unconfirmed.map((r) => r.item.name), ["three", "four"])
    assert.deepEqual(sections.closed.map((c) => c.registry.name), ["a"])
    assert.equal(sections.closedCount, 1)
  })

  it("orders registries by how many results they have, then as the search did", () => {
    const sections = sectionResults([
      item("few", "1", "gated"),
      item("tied", "1", "gated"),
      item("most", "1", "gated"),
      item("most", "2", "gated"),
    ])
    assert.deepEqual(sections.closed.map((c) => c.registry.name), ["most", "few", "tied"])
  })

  it("says what a registry asks for only when all of its results agree", () => {
    const sections = sectionResults([
      item("agrees", "1", "license"),
      item("agrees", "2", "license"),
      item("mixes", "1", "license"),
      item("mixes", "2", "account"),
      item("silent", "1", "gated"),
    ])
    assert.deepEqual(
      Object.fromEntries(sections.closed.map((c) => [c.registry.name, c.ask])),
      { agrees: "license", mixes: "gated", silent: "gated" }
    )
  })
})
