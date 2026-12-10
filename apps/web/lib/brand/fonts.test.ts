// The preview never contacts Google Fonts on its own: only after "Load brand
// fonts", and only for the names that were loaded.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"
import { fontKey, fontRequests } from "./fonts.ts"

const GOOGLE = /fonts\.(googleapis|gstatic)\.com/

describe("brand fonts", () => {
  const key = fontKey("Bricolage Grotesque", "DM Sans")

  it("asks Google Fonts for nothing before the click", () => {
    assert.deepEqual(fontRequests(key, null), [])
  })

  it("asks for the loaded names after the click", () => {
    const requests = fontRequests(key, key)
    assert.equal(requests.length, 2)
    for (const { first, fallback } of requests) {
      assert.match(first, /^https:\/\/fonts\.googleapis\.com\/css2\?family=/)
      assert.match(fallback, /^https:\/\/fonts\.googleapis\.com\/css2\?family=/)
    }
    assert.match(requests[0]!.first, /family=Bricolage\+Grotesque:wght@400;500;600/)
  })

  it("asks for nothing when the names change, until the next click", () => {
    const changed = fontKey("Bricolage Grotesque", "Inter")
    assert.notEqual(changed, key)
    assert.deepEqual(fontRequests(changed, key), [])
    assert.equal(fontRequests(changed, changed).length, 2)
  })

  it("has nothing to load without font names", () => {
    assert.equal(fontKey(null, null), "")
    assert.deepEqual(fontRequests("", ""), [])
  })

  it("are only contacted from lib/brand/fonts.ts, and nothing remembers the choice", () => {
    const web = join(import.meta.dirname, "../..")
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((name) => {
        const path = join(dir, name)
        if (statSync(path).isDirectory()) return files(path)
        return /\.(ts|tsx|mjs|js|css)$/.test(name) && !name.endsWith(".test.ts") ? [path] : []
      })
    const sources = ["app", "components", "lib"].flatMap((dir) => files(join(web, dir)))
    const contacting = sources.filter((path) => GOOGLE.test(readFileSync(path, "utf8")))
    assert.deepEqual(contacting.map((path) => path.slice(web.length + 1)), ["lib/brand/fonts.ts"])

    const hook = readFileSync(join(web, "components/dashboard/brand/use-brand-fonts.ts"), "utf8")
    assert.doesNotMatch(hook, /localStorage|sessionStorage|cookie|fetch\(|track\(/)
  })
})
