import { strict as assert } from "node:assert"
import { afterEach, describe, it, mock } from "node:test"
import { BRIEFLY, FOR_AN_HOUR } from "./cdn-cache.ts"
import { readItem } from "./registry-item-source.ts"

const view: Parameters<typeof readItem>[0] = {
  itemBase: "https://example.com/r",
  items: [
    { name: "button", type: "registry:ui" },
    { name: "pro-table", type: "registry:ui", resolution: "gated" },
    { name: "old-card", type: "registry:ui", resolution: "gone" },
  ],
}

afterEach(() => mock.restoreAll())

async function read(name: string, answer: () => Response | Promise<Response>) {
  mock.method(globalThis, "fetch", async () => answer())
  const error = mock.method(console, "error", () => {})
  const source = await readItem(view, "Example", name)
  return { source, recorded: error.mock.calls.map((call) => call.arguments[0]) }
}

const page = () => new Response("<!DOCTYPE html><title>Home</title>", { status: 200 })
const status = (code: number, headers?: HeadersInit) => () => new Response("", { status: code, headers })

describe("readItem", () => {
  it("returns the item", async () => {
    const { source, recorded } = await read("button", () => Response.json({ name: "button" }))
    assert.deepEqual(source, { ok: true, item: { name: "button" } })
    assert.deepEqual(recorded, [])
  })

  it("says not found when the item isn't there, and records nothing", async () => {
    for (const code of [404, 410]) {
      const { source, recorded } = await read("nope", status(code))
      assert.deepEqual(source, { ok: false, status: 404, message: "Item not found" })
      assert.deepEqual(recorded, [])
    }
  })

  it("says not found for an item the registry doesn't list, however it refuses", async () => {
    for (const name of ["nope", "old-card"]) {
      for (const code of [401, 402, 403, 500]) {
        const { source, recorded } = await read(name, status(code))
        assert.deepEqual(source, { ok: false, status: 404, message: "Item not found" })
        assert.deepEqual(recorded, [])
      }
    }
  })

  it("asks to come back when a throttled registry can't say whether an item is there", async () => {
    const { source } = await read("nope", status(429))
    assert.ok(!source.ok)
    assert.equal(source.status, 503)
  })

  it("says the registry didn't answer when it's down, and records whose failure it is", async () => {
    const { source, recorded } = await read("button", () => {
      throw new TypeError("fetch failed")
    })
    assert.deepEqual(source, {
      ok: false,
      status: 502,
      message: 'Origin registry "Example" didn\'t answer. Try again later.',
      headers: { "Cache-Control": BRIEFLY },
    })
    assert.deepEqual(recorded, ["[registry] Example: didn't answer"])
  })

  it("passes on a registry's own error", async () => {
    const { source, recorded } = await read("button", status(500))
    assert.ok(!source.ok)
    assert.equal(source.status, 502)
    assert.match(source.message, /"Example" responded 500/)
    assert.deepEqual(source.headers, { "Cache-Control": BRIEFLY })
    assert.deepEqual(recorded, ["[registry] Example: responded 500"])
  })

  it("says when to come back if the registry is throttling", async () => {
    const { source } = await read("button", status(429, { "Retry-After": "120" }))
    assert.ok(!source.ok)
    assert.equal(source.status, 503)
    assert.deepEqual(source.headers, { "Retry-After": "120", "Cache-Control": BRIEFLY })
  })

  it("says a closed item asks for access, which is nobody's failure", async () => {
    for (const [name, code] of [["button", 401], ["button", 402], ["pro-table", 403]] as const) {
      const { source, recorded } = await read(name, status(code))
      assert.deepEqual(source, {
        ok: false,
        status: 403,
        message: `"${name}" asks for a login or a license from Example.`,
        headers: { "Cache-Control": FOR_AN_HOUR },
      })
      assert.deepEqual(recorded, [])
    }
  })

  it("takes a 403 on an open item as the registry's failure", async () => {
    const { source, recorded } = await read("button", status(403))
    assert.ok(!source.ok)
    assert.equal(source.status, 502)
    assert.deepEqual(recorded, ["[registry] Example: responded 403"])
  })

  it("tells a page in place of an item from an item that isn't there", async () => {
    for (const name of ["nope", "old-card"]) {
      const { source, recorded } = await read(name, page)
      assert.deepEqual(source, { ok: false, status: 404, message: "Item not found" })
      assert.deepEqual(recorded, [])
    }
    const { source, recorded } = await read("button", page)
    assert.ok(!source.ok)
    assert.equal(source.status, 502)
    assert.deepEqual(recorded, ["[registry] Example: answered something that isn't an item"])
  })
})
