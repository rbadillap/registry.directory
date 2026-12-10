// Vercel Analytics and Speed Insights never measure the Dashboard, and still
// measure the rest of the site.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, it } from "node:test"
import { dropDashboard, isDashboard } from "./measurement.ts"

const web = join(import.meta.dirname, "..")
const read = (path: string) => readFileSync(join(web, path), "utf8")

describe("Vercel measurement", () => {
  it("knows a Dashboard page, as a path or a full URL", () => {
    for (const url of [
      "/dashboard",
      "/dashboard/",
      "/dashboard/acme/brand",
      "/dashboard?from=menu",
      "https://registry.directory/dashboard/acme",
      "https://dev.registry.directory/dashboard#brand",
    ]) {
      assert.ok(isDashboard(url), url)
    }
    for (const url of ["/", "/shadcn", "/dashboards", "/about/licenses", "https://registry.directory/?q=dashboard"]) {
      assert.ok(!isDashboard(url), url)
    }
  })

  // What each library would send on the way in and out of the Dashboard. A
  // reload starts on the page itself; without one, the scripts loaded on the
  // page before still run, so beforeSend is what stops them.
  const journeys: Record<string, string[]> = {
    "entering without a reload": ["https://registry.directory/", "https://registry.directory/dashboard/acme/brand"],
    "entering with a reload": ["https://registry.directory/dashboard/acme"],
    "leaving without a reload": ["https://registry.directory/dashboard/acme", "https://registry.directory/shadcn"],
    "leaving with a reload": ["https://registry.directory/dashboard/acme", "https://registry.directory/about/licenses"],
  }
  for (const [name, urls] of Object.entries(journeys)) {
    it(`sends nothing with a Dashboard URL, and the rest still: ${name}`, () => {
      for (const url of urls) {
        const pageview = { type: "pageview" as const, url }
        const vital = { type: "vital" as const, url }
        if (isDashboard(url)) {
          assert.equal(dropDashboard(pageview), null, url)
          assert.equal(dropDashboard(vital), null, url)
        } else {
          assert.equal(dropDashboard(pageview), pageview, url)
          assert.equal(dropDashboard(vital), vital, url)
        }
      }
    })
  }

  it("are mounted only through SiteMeasurement, with beforeSend in both", () => {
    const layout = read("app/layout.tsx")
    assert.doesNotMatch(layout, /@vercel\/(analytics|speed-insights)/)
    assert.match(layout, /<SiteMeasurement \/>/)
    const site = read("components/site-measurement.tsx")
    assert.match(site, /if \(isDashboard\(pathname \?\? "\/dashboard"\)\) return null/)
    assert.match(site, /<Analytics beforeSend=\{dropDashboard\} \/>/)
    assert.match(site, /<SpeedInsights beforeSend=\{dropDashboard\} \/>/)
    assert.doesNotMatch(read("app/dashboard/layout.tsx"), /@vercel\/(analytics|speed-insights)/)
  })
})
