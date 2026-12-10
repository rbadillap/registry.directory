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
  { name: "chart", type: "registry:block", title: "Chart", description: "", categories: ["data"], demo: "https://globex.dev/chart", registry: globex },
  { name: "dialog", type: "registry:ui", description: "A dialog", categories: [], registry: acme },
]

describe("items file", () => {
  it("lists each registry once", () => {
    const file = encodeItemsFile(items)
    assert.deepEqual(file.registries, [acme, globex])
    assert.deepEqual(file.items.map((item) => item.registry), [0, 1, 0])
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

  it("returns nothing for a malformed file", () => {
    assert.deepEqual(decodeItemsFile(null), [])
    assert.deepEqual(decodeItemsFile({ items: [] }), [])
    assert.deepEqual(decodeItemsFile({ items: [{ registry: acme }] }), [])
  })
})
