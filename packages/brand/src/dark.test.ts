// Dark mode has to be repeatable, measured and respectful of what the person
// set by hand. These are the promises the Dashboard and the skill rely on.
//
// Run with: pnpm --filter @workspace/brand test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import {
  BODY_TEXT_TARGET,
  bodyTextOn,
  formatColor,
  measure,
  reaches,
  TARGETS,
  textOn,
  toColor,
  toHex,
  wcag,
} from "./color.ts"
import {
  check,
  darkParamsSchema,
  DEFAULT_DARK_PARAMS,
  PAIRS,
  parseDarkChoices,
  parseDarkParams,
  parseOverrides,
  sameChoices,
  suggest,
  THEME_TOKENS,
  type DarkParams,
  type ThemeColors,
} from "./dark.ts"
import { toLightTheme } from "./theme.ts"

const theme = (colors: Record<string, string>) => toLightTheme({ colors, fonts: {}, rounded: {} })

/** The sample brands' DESIGN.md colors. */
const FILES = {
  harbor: {
    primary: "#0B4F6C",
    "on-primary": "#FFFFFF",
    secondary: "#DCE8EC",
    "on-secondary": "#0B4F6C",
    tertiary: "#E8834A",
    neutral: "#F6F4EF",
    "on-surface": "#1B2328",
  },
  gray: { primary: "#18181B" },
  vivid: { primary: "#FF2D00", tertiary: "#00E5FF" },
  pale: { primary: "#FFE66D" },
  purple: { primary: "#6D28D9", secondary: "#F5D0FE" },
}

const BRANDS = Object.fromEntries(
  Object.entries(FILES).map(([name, colors]) => [name, theme(colors).colors])
) as Record<keyof typeof FILES, ThemeColors>

const EXTREMES: DarkParams[] = [0.6, 0.8, 1].flatMap((vividness) =>
  [0, 0.012, 0.03].flatMap((chroma) =>
    [0.13, 0.16, 0.22].flatMap((background) =>
      [0.03, 0.06].map((step) => ({ vividness, neutralTint: { chroma }, depth: { background, step } }))
    )
  )
)

const hueDistance = (a: number, b: number) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b))

describe("contrast", () => {
  it("measures WCAG from what the screen shows", () => {
    assert.equal(wcag("#000000", "#ffffff"), 21)
    assert.equal(wcag("#ffffff", "#e8834a"), 2.7)
  })

  it("needs 4.5:1 for text and 3:1 for UI", () => {
    // #767676 on white is 4.54:1, and #949494 is 3.03:1.
    assert.equal(measure("#767676", "#ffffff", "text").pass, true)
    assert.equal(measure("#777777", "#ffffff", "text").pass, false)
    assert.equal(measure("#949494", "#ffffff", "ui").pass, true)
    assert.equal(measure("#949494", "#ffffff", "text").pass, false)
  })

  it("aims a little higher when it derives: 4.6:1 for text and 3.1:1 for UI", () => {
    // #767676 passes WCAG's check at 4.54:1 but is short of the target.
    assert.equal(reaches("#767676", "#ffffff", "text"), false)
    assert.equal(reaches("#737373", "#ffffff", "text"), true)
    assert.equal(reaches("#949494", "#ffffff", "ui"), false)
    assert.equal(reaches("#919191", "#ffffff", "ui"), true)
  })

  it("aims for 7:1 with body text when a lightness gets there, and for 4.6:1 when none does", () => {
    const seven = bodyTextOn(["#ffffff"])
    assert.ok(wcag(seven, "#ffffff") >= BODY_TEXT_TARGET)
    // Mid gray: no lightness reaches 7:1, so it's textOn's color, at its target.
    const middle = "#777777"
    assert.ok(["#000000", "#ffffff"].every((text) => wcag(text, middle) < BODY_TEXT_TARGET))
    assert.equal(bodyTextOn([middle]), textOn(middle))
    // Several surfaces: 7:1 on all of them.
    const surfaces = ["#ffffff", "#eeeeee", "#e0e0e0"] as const
    for (const on of surfaces) assert.ok(wcag(bodyTextOn(surfaces), on) >= BODY_TEXT_TARGET, on)
  })

  it("gives dark body text 7:1 on the background, card and popover, at every setting", () => {
    for (const [name, brand] of Object.entries(BRANDS)) {
      for (const params of EXTREMES) {
        const { dark } = suggest({ light: brand, params })
        for (const on of ["background", "card", "popover"] as const) {
          const ratio = wcag(dark.foreground, dark[on])
          assert.ok(ratio >= BODY_TEXT_TARGET, `${name} ${JSON.stringify(params)}: ${on} ${ratio}`)
        }
      }
    }
  })

  it("moves a brand color until its own text passes on it, not only the background", () => {
    // A mid lightness that stands out on dark, but where neither black nor
    // white reaches 4.6:1. Only a narrow band of lightness does that.
    const band = Array.from({ length: 81 }, (_, i) => formatColor({ l: 0.5 + i * 0.0025, c: 0.05, h: 250 }))
    const found = band.find(
      (value) => reaches(value, formatColor({ l: 0.16, c: 0, h: 0 }), "ui") && !reaches(textOn(value), value, "text")
    )
    assert.ok(found, "no lightness in the band has text below 4.6:1")
    const middle = { ...BRANDS.gray, primary: found }
    const { dark, notes } = suggest({ light: middle, params: { ...DEFAULT_DARK_PARAMS, vividness: 1 } })
    assert.notEqual(dark.primary, formatColor(toColor(middle.primary)))
    assert.ok(reaches(dark["primary-foreground"], dark.primary, "text"))
    assert.ok(notes.some((n) => n.token === "primary" && n.kind === "moved"))

    for (const [name, brand] of Object.entries(BRANDS)) {
      for (const params of EXTREMES) {
        const { dark } = suggest({ light: brand, params })
        assert.ok(reaches(dark["primary-foreground"], dark.primary, "text"), `${name} ${JSON.stringify(params)}`)
      }
    }
  })

  it("derives every dark color to its target, unless the brand color itself can't get there", () => {
    for (const [name, brand] of Object.entries(BRANDS)) {
      const { dark } = suggest({ light: brand, params: DEFAULT_DARK_PARAMS })
      for (const spec of PAIRS) {
        const ratio = wcag(dark[spec.foreground], dark[spec.background])
        if (ratio < TARGETS[spec.kind]) {
          // Only text on a brand color, which textOn makes as high as black or white allow.
          assert.ok(spec.kind === "text" && ratio >= 4.5, `${name}: ${spec.foreground} on ${spec.background} (${ratio})`)
        }
      }
    }
  })
})

describe("parameters", () => {
  it("fills in the defaults", () => {
    assert.deepEqual(parseDarkParams({}), DEFAULT_DARK_PARAMS)
    assert.deepEqual(parseDarkParams({ neutralTint: { hue: 250 } }).neutralTint, { hue: 250, chroma: 0.012 })
  })

  it("accepts both ends of every range and refuses anything past them", () => {
    const cases: [string, number, number, (n: number) => unknown][] = [
      ["vividness", 0.6, 1, (n) => ({ vividness: n })],
      ["hue", 0, 360, (n) => ({ neutralTint: { hue: n } })],
      ["chroma", 0, 0.03, (n) => ({ neutralTint: { chroma: n } })],
      ["background", 0.13, 0.22, (n) => ({ depth: { background: n } })],
      ["step", 0.03, 0.06, (n) => ({ depth: { step: n } })],
    ]
    for (const [name, min, max, make] of cases) {
      assert.doesNotThrow(() => parseDarkParams(make(min)), name)
      assert.doesNotThrow(() => parseDarkParams(make(max)), name)
      for (const bad of [min - 0.001, max + 0.001, NaN, "0.8" as unknown as number]) {
        assert.throws(() => parseDarkParams(make(bad)), Error, `${name}: ${bad}`)
      }
    }
  })

  it("refuses unknown keys", () => {
    assert.throws(() => parseDarkParams({ brightness: 1 }), /brightness/)
    assert.throws(() => parseDarkParams({ depth: { blur: 1 } }), /blur/)
    assert.throws(() => parseDarkParams(null), /object/)
  })

  it("keeps only what was chosen, and adds nothing", () => {
    const cases = [
      {},
      { vividness: 0.8 }, // the same as the default, but chosen
      { neutralTint: { hue: 250 } },
      { neutralTint: { hue: 0 }, depth: { step: 0.03 } },
    ]
    for (const choices of cases) assert.deepEqual(parseDarkChoices(choices), choices)
    assert.deepEqual(parseDarkChoices({ neutralTint: {}, depth: {} }), {})
    assert.throws(() => parseDarkChoices({ vividness: 2 }), /vividness/)
  })

  it("tells a chosen default from a missing value", () => {
    assert.ok(sameChoices({ neutralTint: { hue: 1 } }, { neutralTint: { hue: 1 } }))
    assert.ok(!sameChoices({ vividness: 0.8 }, {}))
    assert.ok(!sameChoices({ neutralTint: { hue: 0 } }, {}))
  })

  it("publishes the defaults in the schema", () => {
    assert.equal(darkParamsSchema.properties.vividness.default, DEFAULT_DARK_PARAMS.vividness)
  })
})

describe("suggest", () => {
  it("gives the same output for the same input, and changes neither input", () => {
    for (const brand of Object.values(BRANDS)) {
      const before = structuredClone(brand)
      const first = suggest({ light: brand, params: DEFAULT_DARK_PARAMS })
      assert.deepEqual(suggest({ light: brand, params: structuredClone(DEFAULT_DARK_PARAMS) }), first)
      assert.deepEqual(brand, before)
    }
  })

  it("never moves the brand's hue, at any setting", () => {
    for (const [name, brand] of Object.entries(BRANDS)) {
      if (name === "gray") continue
      for (const params of EXTREMES) {
        const { dark } = suggest({ light: brand, params })
        const [from, to] = [toColor(brand.primary).h, toColor(dark.primary).h]
        assert.ok(hueDistance(from, to) < 1, `${name}: ${from} became ${to}`)
      }
    }
  })

  // In general, text on a brand color can't be guaranteed to pass: only
  // contrast with the background moves a brand color's lightness. So this test
  // holds every other pair to passing, for any brand. The 5 sample brands do
  // pass on brand colors too, which "never derives a color that fails" checks.
  const onBrand = ["primary-foreground", "secondary-foreground", "accent-foreground"]

  it("passes every pair that isn't text on a brand color, at every setting", () => {
    for (const [name, brand] of Object.entries(BRANDS)) {
      for (const params of EXTREMES) {
        const { dark } = suggest({ light: brand, params })
        for (const p of check({ light: brand, dark })) {
          if (p.mode === "dark" && !p.pass && !onBrand.includes(p.foreground)) {
            assert.fail(`${name} ${JSON.stringify(params)}: ${p.foreground} on ${p.background} (${p.wcag})`)
          }
        }
      }
    }
  })

  it("reports every dark pair that doesn't pass, at every setting", (t) => {
    let failing = 0
    // With WCAG alone, what we derive always passes, so a pinned dark text
    // color is what makes pairs fail here.
    for (const brand of Object.values(BRANDS)) {
      for (const params of EXTREMES) {
        for (const overrides of [{}, { foreground: "#222222" }]) {
          const { dark, notes } = suggest({ light: brand, params, overrides })
          const fails = check({ light: brand, dark }).filter((p) => p.mode === "dark" && !p.pass)
          const reported = notes.filter((n) => n.kind === "fails")
          assert.equal(reported.length, fails.length)
          for (const p of fails) {
            assert.ok(reported.some((n) => n.message.startsWith(`${p.foreground} on ${p.background} is`)))
          }
          failing += fails.length
        }
      }
    }
    assert.ok(failing > 0, "none of these brands has a pair that doesn't pass, so this tests nothing")
    t.diagnostic(`failing dark pairs checked: ${failing}`)
  })

  it("never derives a color that fails, for any sample brand, at any setting, without pins", () => {
    for (const [name, colors] of Object.entries(FILES)) {
      const { colors: lightColors, sources } = theme(colors)
      for (const params of EXTREMES) {
        const { dark, notes } = suggest({ light: lightColors, params })
        assert.deepEqual(notes.filter((n) => n.kind === "fails"), [], name)
        for (const p of check({ light: lightColors, dark })) {
          // In light, a color the file chose is the brand's, not ours.
          if (p.mode === "light" && sources[p.foreground] !== null) continue
          assert.ok(p.pass, `${name} ${p.mode} ${JSON.stringify(params)}: ${p.foreground} on ${p.background} (${p.wcag})`)
        }
      }
    }
  })

  it("keep one or two pinned colors exactly, and report each pair they make fail", () => {
    for (const overrides of [
      { foreground: "#222222" },
      { foreground: "#222222", "muted-foreground": "#2A2A2A" },
    ]) {
      const { dark, notes } = suggest({ light: BRANDS.harbor, params: DEFAULT_DARK_PARAMS, overrides })
      const pairs = check({ light: BRANDS.harbor, dark })
      for (const [token, value] of Object.entries(overrides)) {
        assert.equal(dark[token as keyof ThemeColors], value)
        const fails = pairs.filter((p) => p.mode === "dark" && p.foreground === token && !p.pass)
        assert.ok(fails.length > 0, `${token} doesn't fail`)
        for (const p of fails) {
          assert.ok(notes.some((n) => n.kind === "fails" && n.message.startsWith(`${token} on ${p.background} is`)), `${token} on ${p.background}`)
        }
      }
    }
  })

  it("shows a light pair from the file that fails, with no pins, and keeps its colors", () => {
    // on-primary barely differs from primary.
    const { colors, sources } = theme({ primary: "#0B4F6C", "on-primary": "#0E5370" })
    assert.equal(sources["primary-foreground"], "on-primary")
    // Stored as OKLCH, but the same color the file chose.
    assert.equal(toHex(colors["primary-foreground"]), "#0e5370")
    assert.equal(toHex(colors.primary), "#0b4f6c")
    const pair = check({ light: colors, dark: colors }).find(
      (p) => p.mode === "light" && p.foreground === "primary-foreground" && p.background === "primary"
    )
    assert.equal(pair?.pass, false)
    assert.ok((pair?.wcag ?? 99) < 1.5, String(pair?.wcag))
  })

  it("always follows Brand intensity, even when the color already passes", () => {
    const source = toColor(BRANDS.pale.primary)
    const soft = suggest({ light: BRANDS.pale, params: { ...DEFAULT_DARK_PARAMS, vividness: 0.8 } })
    const softened = toColor(soft.dark.primary)
    assert.equal(softened.l, source.l)
    assert.ok(Math.abs(softened.c - source.c * 0.8) < 0.001, `${softened.c}`)
    assert.ok(hueDistance(softened.h, source.h) < 0.1)

    const full = suggest({ light: BRANDS.pale, params: { ...DEFAULT_DARK_PARAMS, vividness: 1 } })
    assert.equal(full.dark.primary, BRANDS.pale.primary)
    for (const { notes } of [soft, full]) {
      assert.ok(!notes.some((n) => n.token === "primary" && n.kind !== "fails"))
    }
  })

  it("moves lightness only as far as the background and its own text need, and says so", () => {
    const { dark, notes } = suggest({ light: BRANDS.harbor, params: DEFAULT_DARK_PARAMS })
    const both = (value: string) => reaches(value, dark.background, "ui") && reaches(textOn(value), value, "text")
    const moved = toColor(dark.primary)
    assert.ok(moved.l > toColor(BRANDS.harbor.primary).l)
    assert.ok(both(dark.primary))
    const oneStepBack = formatColor({ ...moved, l: moved.l - 0.0025 })
    assert.equal(both(oneStepBack), false)
    const note = notes.find((n) => n.token === "primary" && n.kind === "moved")
    assert.match(
      note?.message ?? "",
      /^primary: lightness moved from 0\.40 to 0\.\d\d so it stands out on dark and its text passes on it\.$/
    )
  })

  it("says when sRGB can't show a color's full chroma", () => {
    // A very vivid, very dark blue. Once it's light enough, it doesn't fit.
    const vivid = { ...BRANDS.gray, primary: "oklch(0.3 0.2 264)" }
    const { dark, notes } = suggest({ light: vivid, params: { ...DEFAULT_DARK_PARAMS, vividness: 1 } })
    const wide = suggest({
      light: { ...BRANDS.gray, primary: "oklch(0.75 0.35 150)" },
      params: { ...DEFAULT_DARK_PARAMS, vividness: 1 },
    })
    assert.match(
      wide.notes.find((n) => n.token === "primary" && n.kind === "gamut")?.message ?? "",
      /^primary: chroma lowered from \d\.\d{3} to \d\.\d{3}/
    )
    // A color that fits keeps its chroma, and nothing is said about it.
    const fits = Math.abs(toColor(dark.primary).c - toColor(vivid.primary).c) <= 0.002
    assert.equal(notes.some((n) => n.token === "primary" && n.kind === "gamut"), !fits)
  })

  it("has readable text on every surface at the lightest limits", () => {
    const params: DarkParams = { ...DEFAULT_DARK_PARAMS, depth: { background: 0.22, step: 0.06 } }
    for (const brand of Object.values(BRANDS)) {
      const { dark } = suggest({ light: brand, params })
      const levels = [dark.background, dark.card, dark.popover, dark.muted].map((c) => toColor(c).l)
      assert.deepEqual(levels, [0.22, 0.28, 0.34, 0.4])
      const text = check({ light: brand, dark }).filter(
        (p) => p.mode === "dark" && ["background", "card", "popover", "muted"].includes(p.background) &&
          p.foreground.endsWith("foreground")
      )
      assert.deepEqual(
        text.map((p) => `${p.foreground} on ${p.background}`).sort(),
        [
          "card-foreground on card",
          "foreground on background",
          "muted-foreground on background",
          "muted-foreground on card",
          "muted-foreground on muted",
          "muted-foreground on popover",
          "popover-foreground on popover",
        ]
      )
      for (const p of text) assert.ok(p.pass, `${p.foreground} on ${p.background} (${p.wcag})`)
    }
  })

  it("responds to each of the three controls", () => {
    const at = (params: Partial<DarkParams>) =>
      suggest({ light: BRANDS.harbor, params: { ...DEFAULT_DARK_PARAMS, ...params } }).dark
    assert.ok(toColor(at({ vividness: 1 }).primary).c > toColor(at({ vividness: 0.6 }).primary).c)
    assert.notEqual(
      at({ neutralTint: { hue: 30, chroma: 0.03 } }).background,
      at({ neutralTint: { hue: 250, chroma: 0.03 } }).background
    )
    assert.ok(
      toColor(at({ depth: { background: 0.22, step: 0.04 } }).background).l >
        toColor(at({ depth: { background: 0.13, step: 0.04 } }).background).l
    )
  })

  it("raises each surface above the one below it", () => {
    const { dark } = suggest({ light: BRANDS.harbor, params: DEFAULT_DARK_PARAMS })
    const levels = [dark.background, dark.card, dark.popover, dark.muted].map((c) => toColor(c).l)
    assert.deepEqual(levels, [...levels].sort((a, b) => a - b))
    assert.equal(new Set(levels).size, 4)
  })

  it("keeps a gray brand's grays neutral instead of tinting them pink", () => {
    const { dark } = suggest({ light: BRANDS.gray, params: DEFAULT_DARK_PARAMS })
    assert.equal(toColor(dark.background).c, 0)
  })
})

describe("overrides", () => {
  it("survive a regeneration exactly, whatever the parameters", () => {
    const overrides = { primary: "#FF00AA", background: "rgb(1 2 3)" }
    for (const params of EXTREMES) {
      const { dark } = suggest({ light: BRANDS.harbor, params, overrides })
      assert.equal(dark.primary, "#FF00AA")
      assert.equal(dark.background, "rgb(1 2 3)")
    }
  })

  it("change nothing else", () => {
    const plain = suggest({ light: BRANDS.harbor, params: DEFAULT_DARK_PARAMS }).dark
    const pinned = suggest({
      light: BRANDS.harbor,
      params: DEFAULT_DARK_PARAMS,
      overrides: { primary: "#FF00AA" },
    }).dark
    for (const token of THEME_TOKENS) {
      if (token !== "primary") assert.equal(pinned[token], plain[token], token)
    }
  })

  it("get no note about a color we calculated but didn't use", () => {
    const { dark, notes } = suggest({
      light: BRANDS.harbor,
      params: DEFAULT_DARK_PARAMS,
      overrides: { primary: BRANDS.harbor.primary },
    })
    assert.equal(dark.primary, BRANDS.harbor.primary)
    assert.deepEqual(notes.filter((n) => n.token === "primary").map((n) => n.kind), ["fails"])
  })

  it("that can't be read are reported, never fixed or hidden", () => {
    const { dark, notes } = suggest({
      light: BRANDS.harbor,
      params: DEFAULT_DARK_PARAMS,
      overrides: { foreground: "#222222" },
    })
    assert.equal(dark.foreground, "#222222")
    const note = notes.find((n) => n.kind === "fails" && n.token === "foreground")
    assert.match(note?.message ?? "", /^foreground on background is \d+\.\d\d:1\. It needs 4\.5:1\.$/)
  })

  it("are refused when they aren't a theme color", () => {
    assert.throws(() => parseOverrides({ nope: "#fff" }), /nope/)
    assert.throws(() => parseOverrides({ primary: "red; } body { display: none" }), /needs a color/)
    assert.throws(() => parseOverrides([]), /object/)
    assert.deepEqual(parseOverrides({ primary: "#fff" }), { primary: "#fff" })
  })
})

describe("check", () => {
  it("measures every pair in both modes, with the threshold that applies", () => {
    const { dark } = suggest({ light: BRANDS.harbor, params: DEFAULT_DARK_PARAMS })
    const pairs = check({ light: BRANDS.harbor, dark })
    assert.equal(pairs.length, PAIRS.length * 2)
    assert.equal(pairs.find((p) => p.foreground === "foreground")?.threshold, 4.5)
    assert.equal(pairs.find((p) => p.foreground === "muted-foreground")?.threshold, 4.5)
    assert.equal(pairs.find((p) => p.foreground === "input")?.threshold, 3)
    // Dividers aren't checked.
    assert.equal(pairs.some((p) => p.foreground === "border"), false)
  })
})
