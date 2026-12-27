// The home's pictures: three of them or none, and never one that no longer
// matches what the collection holds.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"
import type { ComponentCollectionCard } from "./component-collections.ts"
import { CAPTURES_SHOWN, HOME_CAPTURES, shownCaptures, type HomeCapture } from "./home-captures.ts"

const card = (over: Partial<ComponentCollectionCard> = {}): ComponentCollectionCard => ({
  registry: "One",
  avatar: null,
  href: "/one/dashboard",
  name: "dashboard",
  title: "Dashboard",
  description: "",
  builtWith: [],
  more: 0,
  demo: "https://one.dev/dashboard",
  ...over,
})
const ours: HomeCapture = {
  registry: "One",
  item: "dashboard",
  light: "/captures/one-light.webp",
  dark: "/captures/one-dark.webp",
}
const theirs: HomeCapture = {
  registry: "Two",
  item: "dashboard",
  light: "https://two.dev/light.webp",
  dark: "https://two.dev/dark.webp",
}
const more: HomeCapture = { ...theirs, registry: "Three" }
const chosen = [theirs, ours, more]

const one = card()
const two = card({ registry: "Two", demo: "https://two.dev/dashboard" })
const three = card({ registry: "Three", demo: "https://three.dev/dashboard" })
const cards = [one, two, three]

describe("shownCaptures", () => {
  it("keeps the order they were chosen in, not the collection's", () => {
    const shown = shownCaptures(chosen, cards, () => true)
    assert.deepEqual(shown?.map(({ registry }) => registry), ["Two", "One", "Three"])
  })

  it("shows none when one of ours has no file", () => {
    assert.equal(shownCaptures(chosen, cards, () => false), null)
  })

  it("doesn't look for the file of a picture on its author's site", () => {
    const linked = chosen.map((capture) => ({ ...theirs, registry: capture.registry }))
    assert.equal(shownCaptures(linked, cards, () => false)?.length, CAPTURES_SHOWN)
  })

  it("shows none when an item, or its preview, is gone", () => {
    const without = (last: ComponentCollectionCard[]) =>
      shownCaptures(chosen, [two, three, ...last], () => true)
    assert.equal(without([one])?.length, CAPTURES_SHOWN)
    assert.equal(without([]), null)
    assert.equal(without([card({ name: "dashboard-2" })]), null)
    assert.equal(without([card({ demo: undefined })]), null)
  })

  it("shows none while there are fewer than three", () => {
    assert.equal(shownCaptures([ours, theirs], cards, () => true), null)
    assert.equal(shownCaptures([], cards, () => true), null)
  })

  it("says premium when not everyone can install it", () => {
    const paid = card({ availability: "license" })
    const shown = shownCaptures(chosen, [paid, two, three], () => true)
    assert.deepEqual(shown?.map(({ premium }) => premium), [false, true, false])
  })
})

describe("HOME_CAPTURES", () => {
  it("has both files, their page and their day for every picture of ours", () => {
    for (const { registry, light, dark, takenFrom, takenOn } of HOME_CAPTURES) {
      const isOurs = light.startsWith("/")
      assert.equal(dark.startsWith("/"), isOurs, registry)
      if (!isOurs) continue
      for (const path of [light, dark]) {
        assert.ok(existsSync(join(import.meta.dirname, "../public", path)), path)
      }
      assert.ok(takenFrom, registry)
      assert.match(takenOn ?? "", /^\d{4}-\d{2}-\d{2}$/, registry)
    }
  })
})
