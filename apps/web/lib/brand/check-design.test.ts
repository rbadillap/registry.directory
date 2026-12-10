// The check decides what can be saved. A file we can't read must never look
// like a file with no errors, and every finding needs copy a person can use.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import { designTokens, writeDesignMd } from "@workspace/brand/design"
import { COLOR_THEMES, DEFAULT_PRESET, presetTokens } from "@workspace/brand/presets"
import { toLightTheme } from "@workspace/brand/theme"
import { checkDesign } from "./check-design.ts"
import { isSample, SAMPLE_DESIGN_MD } from "./sample.ts"
import { MAX_DESIGN_BYTES, type BrandFinding, type CheckedDesign } from "./types.ts"

function checked(text: string): CheckedDesign {
  const result = checkDesign(text)
  assert.equal(result.status, "checked", JSON.stringify(result))
  return result as CheckedDesign
}

const block = (yaml: string, body = "") => `---\n${yaml}\n---\n${body}`

function finding(text: string, rule: string): BrandFinding {
  const result = checked(text)
  const match = result.findings.find((f) => f.rule === rule)
  assert.ok(match, `no ${rule} in ${JSON.stringify(result.findings)}`)
  return match
}

describe("the sample", () => {
  it("is ready to save, with one suggestion and its fix", () => {
    const { name, findings, passes } = checked(SAMPLE_DESIGN_MD)
    assert.equal(name, "Harbor")
    assert.equal(findings.length, 1)
    const [only] = findings
    assert.equal(only?.severity, "warning")
    assert.equal(only?.title, "Text on badge-accent is hard to read")
    assert.match(only?.why ?? "", /#FFFFFF on #E8834A is 2\.70:1/)
    assert.deepEqual(only?.diff, [
      { sign: "-", text: 'textColor: "#FFFFFF"' },
      { sign: "+", text: 'textColor: "#16100D"' },
    ])
    assert.match(only?.fix ?? "", /near-black text instead \(7\.0:1\)/)
    assert.ok(passes.includes("2 type styles: Bricolage Grotesque, DM Sans"))
  })

  it("is recognised with any line endings, and only when unchanged", () => {
    assert.ok(isSample(SAMPLE_DESIGN_MD.replaceAll("\n", "\r\n")))
    assert.ok(!isSample(SAMPLE_DESIGN_MD.replace("Harbor", "Harbour")))
  })

  it("checks the same with Windows line endings and a byte order mark", () => {
    assert.deepEqual(checkDesign(`\uFEFF${SAMPLE_DESIGN_MD.replaceAll("\n", "\r\n")}`), checkDesign(SAMPLE_DESIGN_MD))
  })
})

describe("files we can't read", () => {
  const cases: Record<string, [text: string, reason: RegExp]> = {
    "an empty file": ["", /no token block/],
    "prose only": ["# Harbor\n\nOur blue is #0B4F6C.\n", /no token block/],
    "an empty block": ["---\n---\n\n## Overview\n", /no token block|any tokens/],
    "a block with only a name": [block("name: Harbor"), /any tokens/],
    "a missing quote": [block('colors:\n  primary: "#0B4F6C\nrounded:\n  md: 1px'), /problem near line|can't read/],
    "a list instead of names": [block("- one\n- two"), /any tokens|no token block|can't read/],
    "a binary file": [SAMPLE_DESIGN_MD + "\0", /text file/],
    "a section with the wrong shape": [
      block('colors:\n  primary: "#000"\ncomponents:\n  button: null'),
      /can't read|make sense/,
    ],
    "a file that's too big": ["a".repeat(MAX_DESIGN_BYTES + 1), /over 256 KB/],
    "too many bytes, not characters": ["é".repeat(MAX_DESIGN_BYTES / 2 + 1), /over 256 KB/],
  }
  for (const [name, [text, reason]] of Object.entries(cases)) {
    it(`never passes for a checked one: ${name}`, () => {
      const result = checkDesign(text)
      assert.equal(result.status, "unreadable", JSON.stringify(result))
      assert.match((result as { reason: string }).reason, reason)
    })
  }
})

describe("errors", () => {
  it("explains an invalid color without making up the right one", () => {
    const typo = finding(block('colors:\n  primary: "#0B4F6C"\n  tertiary: "#E8834G"'), "invalid-color")
    assert.equal(typo.severity, "error")
    assert.equal(typo.title, "“tertiary” isn't a valid color")
    assert.match(typo.fix, /Fix the digit/)
    assert.deepEqual(typo.diff, [])
    assert.deepEqual(finding(block('colors:\n  primary: "deep blue"'), "invalid-color").diff, [])
  })

  it("never suggests a value we'd have to make up", () => {
    const files = [
      block('colors:\n  accent: "#FF0000"'), // no primary and no typography
      block("rounded:\n  md: 10px"),
      "# Only prose",
    ]
    for (const text of files) {
      const result = checkDesign(text)
      const added = (result.status === "checked" ? result.findings : [result])
        .flatMap((f) => f.diff)
        .filter((line) => line.sign === "+")
      for (const { text: line } of added) assert.doesNotMatch(line, /#[0-9a-f]{3,}|DM Sans|Harbor/i)
    }
  })

  it("points a broken reference to the closest name, and doesn't guess without one", () => {
    const yaml = (ref: string) =>
      block(`colors:\n  primary: "#0B4F6C"\n  on-primary: "#FFFFFF"\ncomponents:\n  button:\n    backgroundColor: "{colors.${ref}}"`)
    const typo = finding(yaml("primry"), "broken-ref")
    assert.equal(typo.severity, "error")
    assert.equal(typo.path, "components.button.backgroundColor")
    assert.equal(typo.diff[1]?.text, 'backgroundColor: "{colors.primary}"')
    assert.match(typo.fix, /closest name is “primary”/)

    const unknown = finding(yaml("brand"), "broken-ref")
    assert.deepEqual(unknown.diff, [])
    assert.doesNotMatch(unknown.fix, /primary/)
  })

  it("reads the block it points to, not one with the same name before it", () => {
    const text = block(
      'colors:\n  primary: "#0B4F6C"\ntypography:\n  button:\n    fontFamily: Inter\ncomponents:\n  button:\n    textColor: "{colors.primry}"'
    )
    assert.equal(finding(text, "broken-ref").diff[0]?.text, 'textColor: "{colors.primry}"')
  })

  it("explains wrong sizes and repeated names", () => {
    const size = finding(block('colors:\n  primary: "#000"\nrounded:\n  md: 10vw'), "invalid-length")
    assert.deepEqual([size.severity, size.title], ["error", "“md” isn't a valid size"])
    const repeated = finding(block('colors:\n  a-b: "#000"\n  a:\n    b: "#fff"'), "duplicate-token")
    assert.deepEqual([repeated.severity, repeated.title], ["error", "“b” is defined twice"])
  })
})

describe("suggestions", () => {
  it("cover the linter's rules, and never block", () => {
    const text = block('colours:\n  primary: "#000000"\ncolors:\n  accent: "#FF0000"', "\n## Colors\nx\n\n## Overview\ny\n")
    for (const rule of ["missing-primary", "missing-typography", "section-order", "unknown-key"]) {
      const f = finding(text, rule)
      assert.equal(f.severity, "warning", rule)
      assert.ok(f.title && f.why && f.fix, rule)
    }
    // The same misspelled section isn't reported twice.
    assert.equal(checked(text).findings.filter((f) => f.path === "colours").length, 1)
  })

  it("call a color unused only when the theme doesn't use it either", () => {
    const text = block(
      'colors:\n  primary: "#0B4F6C"\n  neutral: "#F6F4EF"\n  lagoon: "#00AAAA"\ncomponents:\n  button:\n    backgroundColor: "{colors.primary}"'
    )
    const unused = checked(text).findings.filter((f) => f.rule === "orphaned-tokens")
    assert.deepEqual(unused.map((f) => f.path), ["colors.lagoon"])
  })
})

describe("brands we write", () => {
  it("have no errors and no suggestions for any shadcn color theme", () => {
    for (const theme of Object.keys(COLOR_THEMES) as (keyof typeof COLOR_THEMES)[]) {
      const text = writeDesignMd({ name: "Acme", ...presetTokens({ ...DEFAULT_PRESET, theme }) })
      assert.deepEqual(checked(text).findings, [], theme)
    }
  })

  it("preview exactly what's saved", () => {
    for (const theme of Object.keys(COLOR_THEMES) as (keyof typeof COLOR_THEMES)[]) {
      for (const radius of ["none", "default", "large"] as const) {
        const input = { name: "Acme", ...presetTokens({ ...DEFAULT_PRESET, theme, radius }) }
        assert.deepEqual(toLightTheme(designTokens(input)), checked(writeDesignMd(input)).theme, theme)
      }
    }
  })

  it("keep the name, fonts and radius", () => {
    const { name, theme } = checked(
      writeDesignMd({
        name: `Acme: "North"`,
        colors: { primary: "#0B4F6C" },
        headingFont: "Lora",
        bodyFont: "Inter",
        radius: "0px",
      })
    )
    assert.equal(name, "Acme North")
    assert.deepEqual(theme.fonts, { heading: "Lora", body: "Inter" })
    assert.equal(theme.radius, "0px")
  })
})
