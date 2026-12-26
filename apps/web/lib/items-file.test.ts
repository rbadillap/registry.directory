// /items.json lists each registry once and points every item at it. The home's
// search reads the file back into full items, so the two directions have to
// agree exactly.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import { decodeItemsFile, encodeItemsFile } from "./items-file.ts"
import type { IndexedItem } from "./items-index.ts"

const acme = { name: "Acme", basePath: "/acme/ui", avatarUrl: "https://github.com/acme.png" }
const globex = { name: "Globex", basePath: "/globex", avatarUrl: null }

const items: IndexedItem[] = [
  { name: "button", type: "registry:ui", description: "A button", categories: [], registry: acme },
  { name: "chart", type: "registry:block", title: "Chart", description: "", categories: ["data"], demo: "https://globex.dev/chart", availability: "gated", registry: globex },
  { name: "dialog", type: "registry:ui", description: "A dialog", categories: [], registry: acme },
]

describe("items file", () => {
  it("lists each registry once", () => {
    const file = encodeItemsFile(items)
    assert.deepEqual(file.registries, [acme, globex])
    assert.deepEqual(file.items.map((item) => item.registry), [0, 1, 0])
  })

  it("writes availability as ranges of positions, and nothing for open items", () => {
    const item = items[0]!
    const file = encodeItemsFile([
      item,
      { ...item, name: "a", availability: "gated" },
      { ...item, name: "b", availability: "gated" },
      { ...item, name: "c", availability: "unverified" },
      { ...item, name: "d", availability: "gated" },
    ])
    assert.deepEqual(file.availability, { gated: [[1, 2], [4, 4]], unverified: [[3, 3]] })
    assert.ok(file.items.every((encoded) => !("availability" in encoded)))
    assert.deepEqual(
      decodeItemsFile(file).map((decoded) => decoded.availability),
      [undefined, "gated", "gated", "unverified", "gated"]
    )
  })

  it("writes categories only on the items that have them", () => {
    const file = encodeItemsFile(items)
    assert.deepEqual(file.items.map((item) => item.categories), [undefined, ["data"], undefined])
    assert.ok(!("categories" in file.items[0]!))
  })

  it("reads a file written when every item carried its categories", () => {
    const file = encodeItemsFile(items)
    file.items = file.items.map((item) => ({ ...item, categories: item.categories ?? [] }))
    assert.deepEqual(decodeItemsFile(file), items)
  })

  it("reads back exactly the items it was given", () => {
    const file = JSON.parse(JSON.stringify(encodeItemsFile(items)))
    assert.deepEqual(decodeItemsFile(file), items)
  })

  it("drops an item that points at no listed registry", () => {
    const file = encodeItemsFile(items)
    file.items[1] = { ...file.items[1]!, registry: 7 }
    assert.deepEqual(decodeItemsFile(file).map((item) => item.name), ["button", "dialog"])
  })

  it("reads a file written before availability existed", () => {
    const { registries, items: listed } = encodeItemsFile(items)
    assert.equal(decodeItemsFile({ registries, items: listed }).length, items.length)
  })

  it("returns nothing for a malformed file", () => {
    assert.deepEqual(decodeItemsFile(null), [])
    assert.deepEqual(decodeItemsFile({ items: [] }), [])
    assert.deepEqual(decodeItemsFile({ items: [{ registry: acme }] }), [])
  })
})
