// A preset code has to mean the same thing here as in shadcn, and a generated
// DESIGN.md can't be broken by what someone types.
//
// Run with: pnpm --filter @workspace/brand test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import { parseColor } from "./color.ts"
import { writeDesignMd } from "./design.ts"
import { BASE_COLORS, COLOR_THEMES, decodePreset, DEFAULT_PRESET, presetTokens } from "./presets.ts"

const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

/** Encodes field indexes by their documented offset, apart from the decoder. */
function encode(version: "a" | "b", fields: [offset: number, index: number][]): string {
  let bits = fields.reduce((sum, [offset, index]) => sum + index * 2 ** offset, 0)
  let code = ""
  do {
    code = DIGITS[bits % 62] + code
    bits = Math.floor(bits / 62)
  } while (bits > 0)
  return version + code
}

const OFFSETS = { menuAccent: 3, radius: 6, font: 10, theme: 22, baseColor: 28, fontHeading: 46 }

describe("decodePreset", () => {
  it("reads the default preset in both versions", () => {
    assert.deepEqual(decodePreset("a0"), DEFAULT_PRESET)
    assert.deepEqual(decodePreset("b0"), DEFAULT_PRESET)
  })

  it("reads every field a brand uses, past 32 bits", () => {
    const code = encode("b", [
      [OFFSETS.menuAccent, 1], // bold
      [OFFSETS.radius, 4], // large
      [OFFSETS.font, 6], // dm-sans
      [OFFSETS.theme, 5], // blue
      [OFFSETS.baseColor, 2], // zinc
      [OFFSETS.fontHeading, 20], // space-grotesk, after "inherit"
    ])
    assert.deepEqual(decodePreset(code), {
      baseColor: "zinc",
      theme: "blue",
      font: "dm-sans",
      fontHeading: "space-grotesk",
      radius: "large",
      menuAccent: "bold",
    })
  })

  it("accepts the code as people copy it", () => {
    const code = encode("b", [[OFFSETS.theme, 5]])
    for (const text of [
      `  ${code} `,
      `npx shadcn@latest init --preset ${code}`,
      `npx shadcn@latest init --preset=${code} --template next`,
      `https://ui.shadcn.com/create?preset=${code}&base=radix`,
    ]) {
      assert.equal(decodePreset(text)?.theme, "blue", text)
    }
  })

  it("refuses anything else", () => {
    for (const text of ["", "a", "c0", "b!", "hello world", "b" + "z".repeat(9), "b" + "0".repeat(20)]) {
      assert.equal(decodePreset(text), null, text)
    }
    // gray is in the format, but shadcn doesn't publish its values anymore.
    assert.equal(decodePreset(encode("b", [[OFFSETS.theme, 3]])), null)
  })
})

describe("presetTokens", () => {
  it("has real colors for every preset", () => {
    const themes = [...Object.keys(BASE_COLORS), ...Object.keys(COLOR_THEMES)]
    for (const theme of themes) {
      for (const baseColor of Object.keys(BASE_COLORS)) {
        const { colors } = presetTokens({ ...DEFAULT_PRESET, theme, baseColor } as typeof DEFAULT_PRESET)
        for (const [name, value] of Object.entries(colors)) assert.ok(parseColor(value), `${theme}.${name}`)
      }
    }
  })

  it("uses the theme's color on the base color's page", () => {
    const { colors } = presetTokens({ ...DEFAULT_PRESET, theme: "blue", baseColor: "stone" })
    assert.equal(colors.primary, COLOR_THEMES.blue[0])
    assert.equal(colors["on-surface"], BASE_COLORS.stone.foreground)
  })

  it("turns a bold menu accent into the primary color, as shadcn does", () => {
    const { colors } = presetTokens({ ...DEFAULT_PRESET, theme: "blue", menuAccent: "bold" })
    assert.equal(colors.tertiary, COLOR_THEMES.blue[0])
  })
})

describe("writeDesignMd", () => {
  it("keeps what someone types inside its own value", () => {
    const text = writeDesignMd({
      name: `Acme"\n---\n# [x](javascript:alert(1)) <b>`,
      colors: { primary: "#0b4f6c", "bad: key": "#fff", neutral: `#fff"\nname: x` },
      headingFont: `Inter"; }`,
      bodyFont: "DM Sans",
      radius: "10px",
    })
    assert.equal(text.match(/^---$/gm)?.length, 2)
    assert.match(text, /^ {2}primary: "#0B4F6C"$/m)
    assert.doesNotMatch(text, /bad: key|javascript:|<b>|name: x/)
    assert.match(text, /fontFamily: "Inter"/)
  })
})
