// A Preview link carries the registry's referral partnership when there is
// one and UTM tags when there is not. Getting this wrong loses a partner's
// credit or sends the visitor somewhere other than the demo.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import { accessHref, demoHref } from "./demo-link.ts"

const affiliate = (affiliate_url: string) => ({
  url: "https://example.test/",
  affiliate_url,
  label: "Example",
  program: "example",
})

describe("demoHref", () => {
  it("carries the partnership's parameters to a demo on the same host", () => {
    assert.equal(
      demoHref("https://ui.aceternity.com/components/hero", "item_preview", affiliate("https://ui.aceternity.com/?ref=registrydirectory")),
      "https://ui.aceternity.com/components/hero?ref=registrydirectory"
    )
  })

  it("treats www. as the same host", () => {
    assert.equal(
      demoHref("https://www.craft.test/blocks/a", "item_preview", affiliate("https://craft.test/?atp=registrydirectory")),
      "https://www.craft.test/blocks/a?atp=registrydirectory"
    )
  })

  it("carries the partnership's parameters to a demo on another of the partner's domains", () => {
    assert.equal(
      demoHref("https://magicui.design/docs/components/dock", "card_preview", affiliate("https://pro.magicui.design/?ref=registrydirectory")),
      "https://magicui.design/docs/components/dock?ref=registrydirectory"
    )
  })

  it("tags a demo with no partnership with UTM", () => {
    const href = new URL(demoHref("https://beui.dev/components/agents/voice-orb", "item_preview"))
    assert.equal(href.searchParams.get("utm_campaign"), "item_preview")
  })
})

describe("accessHref", () => {
  const partner = affiliate("https://craft.test/?atp=registrydirectory")

  it("goes to the item's own page when it is known, with the partnership's parameters", () => {
    assert.equal(
      accessHref({ url: "https://craft.test", demoUrl: "https://craft.test/blocks/a", campaign: "item_license", affiliate: partner }),
      "https://craft.test/blocks/a?atp=registrydirectory"
    )
  })

  it("goes to the partner's referral link when the item's page isn't known", () => {
    assert.equal(
      accessHref({ url: "https://craft.test", campaign: "item_license", affiliate: partner }),
      partner.affiliate_url
    )
  })

  it("tags the registry's site with UTM when there is no partnership", () => {
    const href = new URL(accessHref({ url: "https://beui.dev", campaign: "search_access" }))
    assert.equal(href.hostname, "beui.dev")
    assert.equal(href.searchParams.get("utm_campaign"), "search_access")
  })
})
