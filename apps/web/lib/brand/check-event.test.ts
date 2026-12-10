// What a check records has to match what the person sees, and can't hold
// anything from their file. Neither can the logs.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import type { lint } from "@google/design.md/linter"
import { lint as realLint } from "@google/design.md/linter"
import { checkDesign } from "./check-design.ts"
import { checkEvent } from "./check-event.ts"
import { SAMPLE_DESIGN_MD } from "./sample.ts"
import { readSave } from "./save.ts"
import { LINTER_RULES, OUR_RULES, type DesignCheck, type Rule } from "./types.ts"

const MARKER = "MARKER7Q2X"
const block = (yaml: string) => `---\n${yaml}\n---\n`

/** Checks a file the way the API does, and returns the event and the screen's result. */
function run(text: string, linter?: typeof lint) {
  const result = checkDesign(text, linter)
  const event = checkEvent(text, result)
  return { result, event: event ?? assert.fail("this check recorded no event") }
}

/** The screen, counted by hand: its two groups and the rule next to each finding. */
function onScreen(result: DesignCheck) {
  assert.equal(result.status, "checked")
  if (result.status !== "checked") return assert.fail()
  return {
    errors: result.findings.filter((f) => f.severity === "error").length,
    warnings: result.findings.filter((f) => f.severity === "warning").length,
    rules: [...new Set(result.findings.map((f) => f.rule))],
  }
}

const UNREADABLE = {
  name: "upload_checked",
  props: { errors: 1, warnings: 0, rules: ["unreadable-file"] },
}

describe("the sample", () => {
  const ways: Record<string, () => string | Promise<string>> = {
    "from its button": () => SAMPLE_DESIGN_MD,
    "uploaded as a file": () => new File([SAMPLE_DESIGN_MD], "DESIGN.md").text(),
    "pasted": () => JSON.parse(JSON.stringify({ designMd: SAMPLE_DESIGN_MD })).designMd as string,
    "with Windows line endings": () => SAMPLE_DESIGN_MD.replaceAll("\n", "\r\n"),
  }
  for (const [name, text] of Object.entries(ways)) {
    it(`records no event: ${name}`, async () => {
      const designMd = await text()
      assert.equal(checkEvent(designMd, checkDesign(designMd)), null)
    })
  }

  it("is an upload once anything changes, even a space, or it's an older version", () => {
    for (const text of [
      SAMPLE_DESIGN_MD.replace("Calm", "Calb"),
      `${SAMPLE_DESIGN_MD} `,
      `  ${SAMPLE_DESIGN_MD}`,
      `\n\n${SAMPLE_DESIGN_MD}`,
      `${SAMPLE_DESIGN_MD}\n\n`,
      SAMPLE_DESIGN_MD.trimEnd(),
      // An older sample someone downloaded before we changed it.
      SAMPLE_DESIGN_MD.replace("on-surface: \"#1B2328\"\n", ""),
    ]) {
      assert.notEqual(text, SAMPLE_DESIGN_MD)
      const { event, result } = run(text)
      assert.equal(event?.name, "upload_checked")
      if (result.status === "checked") assert.deepEqual(event?.props, onScreen(result))
    }
  })
})

describe("a file we can't read", () => {
  const throws: typeof lint = () => {
    throw new Error(`${MARKER} broke the linter`)
  }
  const cases: Record<string, [text: string, linter?: typeof lint]> = {
    "no token block": [`# ${MARKER}\n\nOur blue.\n`],
    "YAML that doesn't parse": [block(`colors:\n  ${MARKER}: "#0B4F6C`)],
    "a section defined twice": [
      `${block('colors:\n  primary: "#000000"')}\n\`\`\`yaml\ncolors:\n  ${MARKER}: "#ffffff"\n\`\`\`\n`,
    ],
    "a linter that throws": [block('colors:\n  primary: "#000000"'), throws],
  }
  for (const [name, [text, linter]] of Object.entries(cases)) {
    it(`blocks Save and counts as one error: ${name}`, () => {
      const { result, event } = run(text, linter)
      assert.equal(result.status, "unreadable")
      assert.deepEqual(event, UNREADABLE)
    })
  }

  it("really is a file the linter itself finds no errors in", () => {
    for (const [name, [text, linter]] of Object.entries(cases)) {
      if (linter) continue
      const { summary, findings } = realLint(text)
      assert.deepEqual(summary, { errors: 0, warnings: 1, infos: 0 }, name)
      assert.equal(findings[0]?.rule, undefined, name)
    }
  })
})

describe("upload_checked", () => {
  it("leaves out a hidden unused color and counts one that's shown", () => {
    const component = 'components:\n  button:\n    backgroundColor: "{colors.primary}"'
    const type = "typography:\n  body:\n    fontFamily: Inter"
    const withColor = (line: string) => block(`colors:\n  primary: "#0B4F6C"\n  ${line}\n${type}\n${component}`)

    // Our theme uses `neutral` as its background. The linter doesn't know that.
    const hidden = withColor('neutral: "#F6F4EF"')
    assert.ok(realLint(hidden).findings.some((f) => f.rule === "orphaned-tokens"))
    assert.deepEqual(run(hidden).event.props, { errors: 0, warnings: 0, rules: [] })

    const shown = run(withColor('lagoon: "#00AAAA"'))
    assert.deepEqual(shown.event.props, { errors: 0, warnings: 1, rules: ["orphaned-tokens"] })
    assert.deepEqual(shown.event.props, onScreen(shown.result))
  })

  it("shows an unused color that could fill a variable another color already fills", () => {
    const { event } = run(
      block(
        'colors:\n  primary: "#0B4F6C"\n  neutral: "#FFFFFF"\n  paper: "#EEEEEE"\ntypography:\n  body:\n    fontFamily: Inter\ncomponents:\n  button:\n    backgroundColor: "{colors.primary}"'
      )
    )
    assert.deepEqual(event.props, { errors: 0, warnings: 1, rules: ["orphaned-tokens"] })
  })

  it("gives each problem without a rule name its own name, once in the list", () => {
    const { result, event } = run(
      block(
        `colors:\n  primary: "#0B4F6C"\n  ${MARKER}: "not a color"\n  other: "nope"\nrounded:\n  md: 10vw\ntypography:\n  body:\n    fontFamily: Inter`
      )
    )
    assert.deepEqual(event?.props, { errors: 3, warnings: 0, rules: ["invalid-color", "invalid-length"] })
    assert.deepEqual(event?.props, onScreen(result))
  })

  // Each of our names, from the linter's own findings, the same on screen.
  const named: Record<(typeof OUR_RULES)[number], string> = {
    "invalid-color": block('colors:\n  primary: "#0B4F6G"'),
    "invalid-font": block('colors:\n  primary: "#0B4F6C"\ntypography:\n  body:\n    fontFamily: "#0B4F6C"'),
    "invalid-length": block('colors:\n  primary: "#0B4F6C"\nrounded:\n  md: 10vw'),
    "duplicate-token": block('colors:\n  primary: "#0B4F6C"\n  a-b: "#000000"\n  a:\n    b: "#FFFFFF"'),
    "unknown-property": block('colors:\n  primary: "#0B4F6C"\ntypography:\n  body:\n    fontFamily: Inter\n    shadow: 1px'),
    // Deeper than the linter's limit of 20 levels.
    "unexpected-shape": block(
      `colors:\n  primary: "#0B4F6C"\n${Array.from({ length: 22 }, (_, i) => `${"  ".repeat(i + 1)}n${i}:`).join("\n")}\n${"  ".repeat(23)}x: "#000000"`
    ),
  }
  for (const [rule, text] of Object.entries(named)) {
    it(`names ${rule}, on screen and in the event`, () => {
      const { result, event } = run(text)
      assert.ok(event?.props.rules.includes(rule as Rule), JSON.stringify(event))
      assert.deepEqual(event?.props, onScreen(result))
    })
  }

  it("names the linter's broken-ref about an unknown component property unknown-property", () => {
    const linter: typeof lint = (text) => ({
      ...realLint(text),
      findings: [
        {
          severity: "warning",
          rule: "broken-ref",
          path: "components.button",
          message: `'${MARKER}' is not a valid component sub-token`,
        },
      ],
    })
    const { result, event } = run(SAMPLE_DESIGN_MD.replace("Calm", "Calb"), linter)
    assert.deepEqual(event?.props, { errors: 0, warnings: 1, rules: ["unknown-property"] })
    assert.deepEqual(event?.props, onScreen(result))
  })

  it("counts another finding with no rule name as other", () => {
    const linter: typeof lint = (text) => ({
      ...realLint(text),
      findings: [{ severity: "error", path: `colors.${MARKER}`, message: `${MARKER} something new` }],
    })
    const { result, event } = run(SAMPLE_DESIGN_MD.replace("Calm", "Calb"), linter)
    assert.deepEqual(event?.props, { errors: 1, warnings: 0, rules: ["other"] })
    assert.deepEqual(event?.props, onScreen(result))
    assert.ok(!JSON.stringify(event).includes(MARKER))
  })

  it("counts a finding as other when the message we name it by changes, and it still blocks Save", () => {
    const changed = (text: string) => {
      const report = realLint(text)
      return {
        ...report,
        findings: report.findings.map((f) => ({ ...f, message: f.message.replace("not a valid color", `${MARKER} changed`) })),
      }
    }
    const text = block('colors:\n  primary: "#0B4F6C"\n  accent: "#0B4F6G"\ntypography:\n  body:\n    fontFamily: Inter')
    assert.deepEqual(run(text).event?.props.rules, ["invalid-color"])
    const { result, event } = run(text, changed)
    assert.deepEqual(event?.props, { errors: 1, warnings: 0, rules: ["other"] })
    assert.deepEqual(event?.props, onScreen(result))
    assert.ok(!JSON.stringify(event).includes(MARKER))
    assert.throws(() => readSave({ designMd: text, darkParams: {}, darkOverrides: {} }), /1 thing to fix/)
  })

  it("counts a rule that isn't on our list as other, keeping its severity", () => {
    const linter: typeof lint = (text) => {
      const report = realLint(text)
      return {
        ...report,
        findings: [
          { severity: "error", rule: `${MARKER}-rule`, path: `colors.${MARKER}`, message: MARKER },
          { severity: "info", rule: "token-summary", message: MARKER },
        ],
      }
    }
    const { result, event } = run(SAMPLE_DESIGN_MD.replace("Calm", "Calb"), linter)
    assert.deepEqual(event.props, { errors: 1, warnings: 0, rules: ["other"] })
    assert.deepEqual(event.props, onScreen(result))
  })

  it("matches the screen and holds only our own names, whatever the file says", () => {
    const allowed = new Set<string>([...LINTER_RULES, ...OUR_RULES, "other", "unreadable-file"])
    const files = [
      block(`name: ${MARKER}\n${MARKER}: 1\ncolours:\n  ${MARKER}: "#000000"\ncolors:\n  ${MARKER}: "${MARKER}"`),
      block(`colors:\n  ${MARKER}: "#123456"\ncomponents:\n  ${MARKER}:\n    backgroundColor: "{colors.${MARKER}x}"\n    ${MARKER}: 1px`),
      block(`omitted:\n  - ${MARKER}\n  - colors\ncolors:\n  primary: "#123456"\ntypography:\n  ${MARKER}:\n    ${MARKER}: 1`),
      block(`colors:\n  primary: !${MARKER} "#0B4F6C"`),
      `# ${MARKER}`,
    ]
    const seen = new Set<string>()
    for (const text of files) {
      const { result, event } = run(text)
      assert.equal(event.name, "upload_checked")
      assert.ok(!JSON.stringify(event).includes(MARKER), JSON.stringify(event))
      for (const rule of event.props.rules) {
        assert.ok(allowed.has(rule), rule)
        seen.add(rule)
      }
      if (result.status === "checked") assert.deepEqual(event.props, onScreen(result))
    }
    for (const rule of ["broken-ref", "invalid-color", "unknown-key", "unknown-omission", "redundant-omission"]) {
      assert.ok(seen.has(rule), `no file had ${rule}`)
    }
  })
})

describe("the logs", () => {
  // In another process, so nothing it prints can be missed, whatever prints it.
  const printed = (code: string) => {
    const { stdout, stderr, status } = spawnSync(process.execPath, ["--input-type=module", "-e", code], {
      cwd: import.meta.dirname,
      encoding: "utf8",
    })
    assert.equal(status, 0, "the process failed")
    return stdout + stderr
  }

  const FILES = [
    `---\ncolors:\n  ${MARKER}: "#0B4F6C\n---\n`,
    `---\ncolors:\n  primary: !${MARKER} "#0B4F6C" # ${MARKER}\n---\n`,
    `---\n%${MARKER} 1.0\n---\ncolors:\n  primary: "#000000"\n---\n`,
    `---\ncolors:\n  ? {a: ${MARKER}}\n  : "#000000"\n---\n`,
    `---\ncolors:\n  ${MARKER}: "${MARKER}"\n---\n`,
    `# ${MARKER}\n`,
  ]
  const each = (body: string) => `for (const text of ${JSON.stringify(FILES)}) { ${body} }`

  it("would hold lines from the file if the linter ran on its own", () => {
    const output = printed(`import { lint } from "@google/design.md/linter"\n${each("lint(text)")}`)
    assert.ok(output.includes(MARKER), "the linter no longer does this, so the next test proves nothing")
  })

  it("hold nothing from the file when we check it, or when the linter throws", () => {
    const output = printed(`
import { checkDesign } from ${JSON.stringify(new URL("./check-design.ts", import.meta.url).href)}
import { checkEvent } from ${JSON.stringify(new URL("./check-event.ts", import.meta.url).href)}
const broken = (text) => { process.emitWarning(text); throw new Error(text) }
${each("checkEvent(text, checkDesign(text)); checkEvent(text, checkDesign(text, broken))")}
process.emitWarning("later warnings still work")
console.log("finished")`)
    assert.ok(!output.includes(MARKER), "something from the file was printed")
    assert.match(output, /finished/)
    // Silenced only while the linter runs.
    assert.match(output, /later warnings still work/)
  })
})

describe("the routes", () => {
  const route = (path: string) =>
    readFileSync(new URL(`../../app/api/dashboard/[handle]/brand/${path}`, import.meta.url), "utf8")

  it("record checkEvent's event once per check, and nothing for the sample", () => {
    const check = route("check/route.ts")
    assert.equal(check.match(/track\(/g)?.length, 1)
    assert.match(check, /const event = checkEvent\(designMd, result\)\n  if \(event\) track\(context, event\.name, event\.props\)/)
  })

  it("record nothing when a brand is saved", () => {
    assert.doesNotMatch(route("route.ts"), /track|feedback/)
    assert.doesNotMatch(readFileSync(new URL("./save.ts", import.meta.url), "utf8"), /track\(|createFeedback|writeEvent/)
  })
})
