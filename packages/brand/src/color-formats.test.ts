// Every CSS color format a brand file can use, with what we store and what a
// screen shows. These values were recorded from the code before culori was
// narrowed to the modes we need, so any change in what a format means fails
// here.
//
// Run with: pnpm --filter @workspace/brand test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import { flatten, formatColor, parseColor, toHex, wcag } from "./color.ts"

/** Input, the OKLCH we store, and the hex a screen shows. Null: not a color. */
const FORMATS: [string, string | null, string | null][] = [
  // Hex, with and without transparency (transparency is left out here: see flatten).
  ["#f00", "oklch(0.628 0.2577 29.23)", "#ff0000"],
  ["#FF0000", "oklch(0.628 0.2577 29.23)", "#ff0000"],
  ["#ff000080", "oklch(0.628 0.2577 29.23)", "#ff0000"],
  ["#F00A", "oklch(0.628 0.2577 29.23)", "#ff0000"],
  ["#0b4f6c", "oklch(0.4032 0.0787 233.2)", "#0b4f6c"],
  // Names.
  ["red", "oklch(0.628 0.2577 29.23)", "#ff0000"],
  ["RebeccaPurple", "oklch(0.4403 0.1603 303.37)", "#663399"],
  ["transparent", "oklch(0 0 0)", "#000000"],
  // rgb(), modern and legacy, with values outside the range clipped.
  ["rgb(255 0 0)", "oklch(0.628 0.2577 29.23)", "#ff0000"],
  ["rgb(255, 0, 0)", "oklch(0.628 0.2577 29.23)", "#ff0000"],
  ["rgba(255, 0, 0, 0.5)", "oklch(0.628 0.2577 29.23)", "#ff0000"],
  ["rgb(100% 0% 0%)", "oklch(0.628 0.2577 29.23)", "#ff0000"],
  ["rgb(255 0 0 / 50%)", "oklch(0.628 0.2577 29.23)", "#ff0000"],
  ["rgb(300 -20 0)", "oklch(0.7075 0.1848 28.75)", "#ff6a5a"],
  // hsl(), with angle units.
  ["hsl(120 100% 50%)", "oklch(0.8664 0.2948 142.5)", "#00ff00"],
  ["hsl(120, 100%, 50%)", "oklch(0.8664 0.2948 142.5)", "#00ff00"],
  ["hsla(120, 100%, 50%, .5)", "oklch(0.8664 0.2948 142.5)", "#00ff00"],
  ["hsl(120deg 100% 25%)", "oklch(0.5183 0.1763 142.5)", "#007f00"],
  ["hsl(0.5turn 50% 50%)", "oklch(0.7375 0.1089 195.05)", "#40bfbf"],
  // hwb(). Pure blue loses some chroma when it's fitted to sRGB: that was
  // already so before, and is reported rather than changed here.
  ["hwb(240 0% 0%)", "oklch(0.452 0.2656 264.05)", "#0031e5"],
  ["hwb(240 20% 30% / 0.5)", "oklch(0.4157 0.1947 273.93)", "#3333b3"],
  // lab() and lch().
  ["lab(50 40 -20)", "oklch(0.5854 0.1324 335.46)", "#ab5a9a"],
  ["lab(50% 40 -20)", "oklch(0.5854 0.1324 335.46)", "#ab5a9a"],
  ["lch(50 30 270)", "oklch(0.5733 0.0835 261.45)", "#5d78aa"],
  ["lch(50% 30 270deg)", "oklch(0.5733 0.0835 261.45)", "#5d78aa"],
  // oklab() and oklch(), including a color outside sRGB and a missing hue.
  ["oklab(0.6 0.1 -0.1)", "oklch(0.6 0.1414 315)", "#9f63ba"],
  ["oklab(60% 0.1 -0.1)", "oklch(0.6 0.1414 315)", "#9f63ba"],
  ["oklch(0.7 0.15 30)", "oklch(0.7 0.15 30)", "#ed7665"],
  ["oklch(70% 0.15 30deg)", "oklch(0.7 0.15 30)", "#ed7665"],
  ["oklch(0.7 0.4 150)", "oklch(0.7 0.1928 150)", "#00be58"],
  ["oklch(0.7 0.15 none)", "oklch(0.7 0.15 0)", "#e7729b"],
  ["oklch(1 0 0 / 10%)", "oklch(1 0 0)", "#ffffff"],
  ["oklch(0.5 0 0)", "oklch(0.5 0 0)", "#636363"],
  // color(), in every space CSS defines. Wide-gamut colors are fitted to sRGB.
  ["color(srgb 1 0 0)", "oklch(0.628 0.2577 29.23)", "#ff0000"],
  ["color(srgb-linear 0.5 0.5 0.5)", "oklch(0.7937 0 0)", "#bcbcbc"],
  ["color(display-p3 1 0 0)", "oklch(0.6486 0.2375 28.96)", "#ff3428"],
  ["color(a98-rgb 1 0 0)", "oklch(0.7022 0.1894 29.23)", "#ff6655"],
  ["color(prophoto-rgb 0.5 0.5 0.5)", "oklch(0.6598 0 0)", "#929292"],
  ["color(rec2020 1 0 0)", "oklch(0.6871 0.202 24.19)", "#ff5959"],
  ["color(xyz 0.2 0.3 0.4)", "oklch(0.6555 0.1123 192.83)", "#00a6a3"],
  ["color(xyz-d50 0.2 0.3 0.4)", "oklch(0.66 0.1133 207.38)", "#00a5b6"],
  ["color(xyz-d65 0.2 0.3 0.4)", "oklch(0.6555 0.1123 192.83)", "#00a6a3"],
  ["color(srgb 1 0 0 / 0.25)", "oklch(0.628 0.2577 29.23)", "#ff0000"],
  // Not colors.
  ["", null, null],
  ["nope", null, null],
  ["#ggg", null, null],
  ["#12345", null, null],
  ["rgb(1 2)", null, null],
  ["red; }", null, null],
  ["oklch(", null, null],
  ["url(x)", null, null],
  ["hsl(120 100% 50%) red", null, null],
]

/**
 * culori's own color(--name …) syntax isn't CSS: no browser draws it, so a
 * brand that used it would only look right in our preview. It isn't a color.
 */
const NOT_CSS: [string, null, null][] = [
  "hsv 0 1 1",
  "hsi 0 1 0.5",
  "okhsl 0 1 0.5",
  "okhsv 0 1 1",
  "lab-d65 50 40 -20",
  "lch-d65 50 30 270",
  "luv 50 40 -20",
  "lchuv 50 30 270",
  "din99o-lab 50 10 -10",
  "din99o-lch 50 10 270",
  "jzazbz 0.1 0.01 -0.01",
  "jzczhz 0.1 0.01 270",
  "ictcp 0.5 0.1 -0.1",
  "xyb 0.01 0.5 0.4",
  "yiq 0.5 0.1 0.1",
  "cubehelix 0 1 0.5",
].map((values) => [`color(--${values})`, null, null])

describe("color formats", () => {
  for (const [input, stored, hex] of [...FORMATS, ...NOT_CSS]) {
    it(`reads ${JSON.stringify(input)}`, () => {
      const color = parseColor(input)
      if (stored === null) {
        assert.equal(color, null)
        assert.throws(() => toHex(input))
        return
      }
      assert.ok(color)
      assert.equal(formatColor(color), stored)
      assert.equal(toHex(input), hex)
    })
  }

  it("lays a see-through color over its background", () => {
    for (const [over, under, result] of [
      ["rgba(255, 0, 0, 0.5)", "#ffffff", "#ff8080"],
      ["oklch(1 0 0 / 10%)", "#0a0a0a", "#232323"],
      ["#00000080", "#ff0000", "#7f0000"],
      ["transparent", "#123456", "#123456"],
      ["#ff0000", "#000000", "#ff0000"],
    ])
      assert.equal(flatten(over!, under!), result, `${over} over ${under}`)
  })

  it("rounds, wraps the hue and fits what we store to sRGB", () => {
    for (const [value, result] of [
      [{ l: 0.123456, c: 0.0123456, h: 370.555 }, "oklch(0.1235 0.0123 10.56)"],
      [{ l: 0.5, c: 0.00004, h: 200 }, "oklch(0.5 0 0)"],
      [{ l: 0.7, c: 0.5, h: 145 }, "oklch(0.7 0.2202 145)"],
      [{ l: 1, c: 0, h: 0 }, "oklch(1 0 0)"],
      [{ l: 0, c: 0, h: 0 }, "oklch(0 0 0)"],
      [{ l: 0.62, c: 0.2, h: -30 }, "oklch(0.62 0.2 330)"],
    ] as const)
      assert.equal(formatColor(value), result, JSON.stringify(value))
  })

  it("measures contrast the same way for every format", () => {
    for (const [a, b, result] of [
      ["#000000", "#ffffff", 21],
      ["#767676", "#ffffff", 4.54],
      ["#0b4f6c", "#f6f4ef", 8.13],
      ["oklch(0.7 0.15 30)", "color(display-p3 1 0 0)", 1.28],
    ] as const)
      assert.equal(wcag(a, b), result, `${a} on ${b}`)
  })
})
