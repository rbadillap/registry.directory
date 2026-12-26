// Which items need a step before `shadcn add`, and what that step says.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { readFile } from "node:fs/promises"
import { describe, it } from "node:test"
import { createInstallSetup, setupArgs } from "./install-setup.ts"
import type { RegistryView } from "./registry-data.ts"

const known = new Set(["@public"])
const STEP = ["@acme=https://acme.test/r/{name}.json"]

/** A registry whose items are given as name → what they depend on. */
function setups(
  items: Record<string, string[]>,
  { namespace, names = known }: { namespace?: string; names?: Set<string> } = {}
) {
  const view = {
    itemBase: "https://acme.test/r",
    items: Object.entries(items).map(([name, registryDependencies]) => ({
      name,
      type: "registry:ui",
      registryDependencies,
    })),
  } as unknown as Pick<RegistryView, "itemBase" | "items">
  const setupFor = createInstallSetup(view, { namespace }, names)
  return Object.fromEntries(view.items.map((item) => [item.name, setupFor(item)]))
}

describe("createInstallSetup", () => {
  it("asks for the step only where an item uses the registry's short name", () => {
    assert.deepEqual(setups({ theme: ["utils"], card: ["@acme/theme"] }), {
      theme: [],
      card: STEP,
    })
  })

  it("asks for nothing once the CLI can find the name by itself", () => {
    const names = new Set(["@acme"])
    assert.deepEqual(setups({ theme: [], card: ["@ACME/theme"] }, { names }).card, [])
  })

  it("follows dependencies of dependencies, by URL and by name", () => {
    const result = setups({
      theme: [],
      card: ["@acme/theme"],
      page: ["https://acme.test/r/card.json"],
      site: ["https://acme.test/r/page.json"],
    })
    assert.deepEqual(result.page, STEP)
    assert.deepEqual(result.site, STEP)
  })

  it("survives items that depend on each other", () => {
    const result = setups({ a: ["@acme/b"], b: ["@acme/a"] })
    assert.deepEqual(result, { a: STEP, b: STEP })
  })

  it("never guesses the address of somebody else's name", () => {
    assert.deepEqual(setups({ card: ["@stranger/button", "@public/x", "@shadcn/y"] }).card, [])
  })

  it("covers a command that uses a short name the CLI can't find", () => {
    assert.deepEqual(setups({ card: [] }, { namespace: "@acme" }).card, STEP)
    assert.deepEqual(setups({ card: [] }, { namespace: "@public" }).card, [])
  })
})

describe("setupArgs", () => {
  it("quotes each registry, so no shell reads the @ or the braces", () => {
    assert.equal(
      setupArgs(STEP),
      'registry add "@acme=https://acme.test/r/{name}.json"'
    )
  })
})

// The committed data, so that a change in how authors write dependencies, or
// a list of names that came back broken, shows up here.
describe("the committed catalog", () => {
  const read = async (path: string) =>
    JSON.parse(await readFile(new URL(`../data/${path}`, import.meta.url), "utf8"))

  it("knows the names in shadcn's public index", async () => {
    const names: string[] = await read("namespaces.json")
    assert.ok(names.length > 100, `only ${names.length} names`)
    assert.ok(names.includes("@aceternity"))
  })
})
