// The home's pictures: three of them or none, and never one that no longer
// matches what its registry holds.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { existsSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"
import {
  CAPTURES_SHOWN,
  HOME_CAPTURES,
  shownCaptures,
  type CaptureSource,
  type HomeCapture,
} from "./home-captures.ts"

type Item = Pick<CaptureSource["items"][number], "name" | "resolution">

const source = (
  name: string,
  { item = {}, ...over }: Partial<CaptureSource> & { item?: Partial<Item> } = {}
): CaptureSource => ({
  entry: { name, description: "", url: `https://${name}.dev` },
  avatarUrl: null,
  items: [
    { name: "other", type: "registry:block" },
    { name: "dashboard", type: "registry:block", ...item },
  ],
  demos: { dashboard: `https://${name}.dev/dashboard` },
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

const one = source("One")
const two = source("Two")
const three = source("Three")
const sources = [one, two, three]

describe("shownCaptures", () => {
  it("keeps the order they were chosen in, not the collection's", () => {
    const shown = shownCaptures(chosen, sources, () => true)
    assert.deepEqual(shown?.map(({ registry }) => registry), ["Two", "One", "Three"])
  })

  it("shows none when one of ours has no file", () => {
    assert.equal(shownCaptures(chosen, sources, () => false), null)
  })

  it("doesn't look for the file of a picture on its author's site", () => {
    const linked = chosen.map((capture) => ({ ...theirs, registry: capture.registry }))
    assert.equal(shownCaptures(linked, sources, () => false)?.length, CAPTURES_SHOWN)
  })

  it("shows none when an item, or its preview, is gone", () => {
    const without = (last: CaptureSource[]) =>
      shownCaptures(chosen, [two, three, ...last], () => true)
    assert.equal(without([one])?.length, CAPTURES_SHOWN)
    assert.equal(without([]), null)
    assert.equal(without([source("One", { item: { name: "dashboard-2" } })]), null)
    assert.equal(without([source("One", { item: { resolution: "gone" } })]), null)
    assert.equal(without([source("One", { demos: {} })]), null)
  })

  it("shows none while there are fewer than three", () => {
    assert.equal(shownCaptures([ours, theirs], sources, () => true), null)
    assert.equal(shownCaptures([], sources, () => true), null)
  })

  it("uses the only picture an author publishes in both themes", () => {
    const { dark: _, ...single } = theirs
    const shown = shownCaptures([single, ours, more], sources, () => true)
    assert.equal(shown?.[0]?.dark, theirs.light)
  })

  it("keeps a partner's referral on the link, and says it is one", () => {
    const affiliate = {
      url: "https://One.dev",
      affiliate_url: "https://one.dev/?via=us",
      label: "One",
      program: "one",
    }
    const shown = shownCaptures(chosen, [source("One", { affiliate }), two, three], () => true)
    assert.equal(shown?.[1]?.href, "https://one.dev/dashboard?via=us")
    assert.deepEqual(shown?.map(({ sponsored }) => sponsored), [false, true, false])
  })

  it("says premium when not everyone can install it", () => {
    const paid = source("One", { item: { resolution: "gated" } })
    const shown = shownCaptures(chosen, [paid, two, three], () => true)
    assert.deepEqual(shown?.map(({ premium }) => premium), [false, true, false])
  })
})

describe("HOME_CAPTURES", () => {
  it("has both files, their page and their day for every picture of ours", () => {
    for (const { registry, light, dark, takenFrom, takenOn } of HOME_CAPTURES) {
      const isOurs = light.startsWith("/")
      if (!isOurs) {
        assert.ok(!dark?.startsWith("/"), registry)
        continue
      }
      assert.ok(dark, registry)
      for (const path of [light, dark]) {
        assert.ok(existsSync(join(import.meta.dirname, "../public", path)), path)
      }
      assert.ok(takenFrom, registry)
      assert.match(takenOn ?? "", /^\d{4}-\d{2}-\d{2}$/, registry)
    }
  })
})
