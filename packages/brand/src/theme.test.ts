// A color from the file is the brand's and stays exact; a color we derive is
// marked as ours and has to be readable.
//
// Run with: pnpm --filter @workspace/brand test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import { BODY_TEXT_TARGET, measure, toColor, toHex, wcag } from "./color.ts"
import { check } from "./dark.ts"
import { DEFAULT_RADIUS, fontName, THEME_TOKENS, toLightTheme } from "./theme.ts"

const HARBOR = {
  colors: {
    primary: "#0b4f6c",
    "on-primary": "#ffffff",
    secondary: "#dce8ec",
    "on-secondary": "#0b4f6c",
    tertiary: "#e8834a",
    neutral: "#f6f4ef",
    "on-surface": "#1b2328",
  },
  fonts: { h1: "Bricolage Grotesque", "body-md": "DM Sans" },
  rounded: { sm: "6px", md: "10px" },
}

describe("toLightTheme", () => {
  it("maps the file's colors to shadcn exactly, and says where each came from", () => {
    const { colors, sources } = toLightTheme(HARBOR)
    const expected = {
      primary: ["#0b4f6c", "primary"],
      "primary-foreground": ["#ffffff", "on-primary"],
      background: ["#f6f4ef", "neutral"],
      foreground: ["#1b2328", "on-surface"],
      accent: ["#e8834a", "tertiary"],
    } as const
    for (const [token, [hex, source]] of Object.entries(expected)) {
      assert.equal(toHex(colors[token as keyof typeof expected]), hex, token)
      assert.equal(sources[token as keyof typeof expected], source, token)
    }
    assert.equal(toHex(toLightTheme({ ...HARBOR, colors: { error: "#b3261e" } }).colors.destructive), "#b3261e")
  })

  it("fills every variable and marks what it derived", () => {
    const { colors, sources } = toLightTheme(HARBOR)
    for (const token of THEME_TOKENS) assert.match(colors[token], /^oklch\(/, token)
    assert.equal(sources.border, null)
    assert.equal(sources["accent-foreground"], null)
  })

  it("takes the background from background, then surface, then a light enough neutral", () => {
    const from = (colors: Record<string, string>) => toLightTheme({ ...HARBOR, colors: { primary: "#000", ...colors } })
    const all = { background: "#fefefe", surface: "#fafafa", neutral: "#f6f4ef" }
    assert.equal(from(all).sources.background, "background")
    assert.equal(from({ surface: all.surface, neutral: all.neutral }).sources.background, "surface")
    assert.equal(from({ neutral: all.neutral }).sources.background, "neutral")
    // Under 0.90 OKLCH lightness a neutral is a gray, not a page: the background is derived.
    const gray = "oklch(0.89 0.01 80)"
    const { sources, colors } = from({ neutral: gray })
    assert.equal(sources.background, null)
    assert.ok(toColor(colors.background).l > 0.95)
    assert.equal(from({ neutral: "oklch(0.9 0.01 80)" }).sources.background, "neutral")
    // A dark background or surface the file chose is still used.
    assert.equal(from({ surface: "#101010", neutral: all.neutral }).sources.background, "surface")
  })

  it("aims derived body text at 7:1 when the page allows it", () => {
    for (const neutral of ["#ffffff", "#f6f4ef", "#e8f0ff", "#fff3c4"]) {
      const { colors, sources } = toLightTheme({ colors: { primary: "#0b4f6c", neutral }, fonts: {}, rounded: {} })
      assert.equal(sources.foreground, null)
      assert.ok(wcag(colors.foreground, colors.background) >= BODY_TEXT_TARGET, neutral)
      assert.ok(wcag(colors["card-foreground"], colors.card) >= BODY_TEXT_TARGET, neutral)
    }
  })

  it("derives readable colors for very different brands, even with no colors at all", () => {
    for (const colors of [
      {},
      { primary: "#18181b" },
      { primary: "#ff2d00" },
      { primary: "#ffe66d" },
      { primary: "#6d28d9", neutral: "#ffffff" },
      { primary: "#7dd3fc", neutral: "#0b1120" },
    ] as Record<string, string>[]) {
      const theme = toLightTheme({ colors, fonts: {}, rounded: {} })
      for (const p of check({ light: theme.colors, dark: theme.colors })) {
        // `primary` on the page is the brand's own choice, not something we derived.
        const ours = theme.sources[p.foreground] === null
        if (p.mode !== "light" || !ours) continue
        // Where black or white text can pass, what we derived has to pass too.
        const base = theme.colors[p.background]
        const possible = ["#000000", "#ffffff"].some((text) => measure(text, base, p.kind).pass)
        if (possible) assert.ok(p.pass, `${JSON.stringify(colors)}: ${p.foreground} on ${p.background} (${p.wcag})`)
      }
    }
  })

  it("reads the brand's fonts and radius", () => {
    const { fonts, radius } = toLightTheme(HARBOR)
    assert.deepEqual(fonts, { heading: "Bricolage Grotesque", body: "DM Sans" })
    assert.equal(radius, "10px")
    assert.equal(toLightTheme({ colors: {}, fonts: {}, rounded: {} }).radius, DEFAULT_RADIUS)
  })

  it("never lets a value carry CSS of its own", () => {
    assert.equal(fontName(`"DM Sans", sans-serif`), "DM Sans")
    assert.equal(fontName("x; } body { display: none"), null)
    assert.equal(fontName("url(https://example.test)"), null)
    const theme = toLightTheme({ colors: { primary: "red; }" }, fonts: {}, rounded: { md: "1px; }" } })
    assert.equal(theme.radius, DEFAULT_RADIUS)
    assert.equal(theme.sources.primary, null)
  })

  it("can't be confused by names every object inherits", () => {
    assert.equal(toLightTheme({ colors: {}, fonts: { body: "Inter" }, rounded: {} }).sources.primary, null)
  })
})

describe("derived text", () => {
  it("passes on the sample's copper, which white text doesn't", () => {
    const { colors } = toLightTheme(HARBOR)
    assert.equal(measure("#ffffff", colors.accent, "text").pass, false)
    assert.ok(measure(colors["accent-foreground"], colors.accent, "text").wcag >= 4.5)
  })
})
