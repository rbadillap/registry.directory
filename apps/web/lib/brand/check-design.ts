// Checks a DESIGN.md with @google/design.md's linter and explains what it
// found in plain words. Server only: the linter reads its configuration from
// disk when it loads, so it can't run in the browser.

import { lint, type DesignSystemState, type Finding } from "@google/design.md/linter"
import { textOn, toHex, wcag } from "@workspace/brand/color"
import { readTokens, toLightTheme } from "@workspace/brand/theme"
import {
  isTooLarge,
  LINTER_RULES,
  type BrandFinding,
  type DesignCheck,
  type DiffLine,
  type Rule,
  type UnreadableDesign,
} from "./types.ts"

const add = (text: string): DiffLine => ({ sign: "+", text })
const remove = (text: string): DiffLine => ({ sign: "-", text })

/**
 * Runs the linter without letting it write to the log. Its YAML parser reports
 * warnings with process.emitWarning, and they quote lines from the file, even
 * for files that have no errors. The linter never waits for anything, so
 * nothing else can run, or lose a warning, until this returns.
 */
function quietly<T>(run: () => T): T {
  const emitWarning = process.emitWarning
  process.emitWarning = () => {}
  try {
    return run()
  } finally {
    process.emitWarning = emitWarning
  }
}

/** Checks a DESIGN.md. `linter` is only replaced in tests. */
export function checkDesign(source: string, linter: typeof lint = lint): DesignCheck {
  // Some Windows editors start the file with an invisible byte order mark.
  const start = source.charCodeAt(0) === 0xfeff ? 1 : 0
  const text = source.slice(start).replace(/\r\n/g, "\n")
  if (isTooLarge(text)) {
    return unreadable(
      "This file is over 256 KB. A DESIGN.md is usually a few KB.",
      "Use a smaller file",
      "A DESIGN.md holds values and short guidance, so it stays small.",
      "Check that this is the right file. Images and full documents belong somewhere else."
    )
  }

  // A binary file renamed to .md. Postgres can't store this character either.
  if (text.includes("\0")) {
    return unreadable(
      "This doesn't look like a text file.",
      "Use a markdown file",
      "A DESIGN.md is plain text, so people and agents can both read it.",
      "Check that you chose your DESIGN.md, not an image or an exported document."
    )
  }

  let report: ReturnType<typeof lint>
  try {
    report = quietly(() => linter(text))
  } catch {
    // The error isn't logged: its message can quote the file.
    return badBlock("We couldn't make sense of the token block at the top.")
  }

  const problem = parseProblem(report.findings, report.designSystem)
  if (problem) return problem

  const system = report.designSystem
  const theme = toLightTheme(readTokens(system))
  // The file's own colors that our theme really uses. Derived ones have no source.
  const used = new Set(
    Object.values(theme.sources).flatMap((name) => (name === null ? [] : [`colors.${name}`]))
  )

  const findings = report.findings
    .filter((finding) => finding.severity !== "info")
    // The linter only knows about components. A color our theme uses isn't unused.
    .filter((finding) => finding.rule !== "orphaned-tokens" || !used.has(finding.path ?? ""))
    // It reports a misspelled section twice. The one with the suggestion says more.
    .filter(
      (finding, _, all) =>
        finding.rule !== "token-like-ignored" ||
        !all.some((other) => other.rule === "unknown-key" && other.path === finding.path)
    )
    .map((finding) => explain(finding, text, system))

  // The linter only asks for a primary color when there are other colors.
  if (system.colors.size === 0 && !findings.some((f) => f.path.startsWith("colors"))) {
    findings.push(explain({ severity: "warning", rule: "missing-primary", message: "" }, text, system))
  }

  return {
    status: "checked",
    name: typeof system.name === "string" ? system.name.trim().slice(0, 80) || "Your brand" : "Your brand",
    findings,
    passes: passes(system, findings, report.sections),
    theme,
  }
}

// --- files we can't read ----------------------------------------------------

function unreadable(reason: string, title: string, why: string, fix: string, diff: DiffLine[] = []): UnreadableDesign {
  return { status: "unreadable", reason, title, why, fix, diff }
}

function badBlock(reason: string): UnreadableDesign {
  return unreadable(
    reason,
    "Fix the token block at the top",
    "Your values have to follow the format exactly, so tools can read them.",
    "Check for a missing quote, a missing colon or a line with the wrong indentation. The sample shows the shape."
  )
}

function noTokens(reason: string): UnreadableDesign {
  return unreadable(
    reason,
    "Add a token block at the top",
    "Your prose is fine, but the exact values have to sit in a block that tools can read.",
    "Start the file with ---, list your tokens, and close with ---. The sample shows the shape.",
    // The shape only. We don't know their values, so we don't make any up.
    [add("---"), add("name: …"), add("colors:"), add("  primary: …"), add("---")]
  )
}

/**
 * The linter reports a file it can't parse as a single warning with no rule
 * and no path, and zero errors. Counting errors alone would let that file be
 * saved, so it's detected here on its own.
 */
function parseProblem(findings: Finding[], system: DesignSystemState): UnreadableDesign | null {
  const [first] = findings
  if (findings.length === 1 && first && !first.rule && !first.path) {
    if (first.message.startsWith("No YAML content")) {
      return noTokens("There's no token block at the top of the file. A DESIGN.md starts with a YAML block between two --- lines.")
    }
    const duplicate = first.message.match(/^Section '([\w-]+)' is defined in both/)
    if (duplicate) return badBlock(`“${duplicate[1]}” is defined more than once. Keep one.`)
    const line = first.message.match(/ at line (\d+)/)
    return badBlock(
      line
        ? `The token block has a problem near line ${line[1]} of the block.`
        : "The token block at the top has a line we can't read."
    )
  }

  const hasTokens = [system.colors, system.typography, system.rounded, system.spacing, system.components]
    .some((group) => group.size > 0)
  // With no tokens, a finding about a value or a misspelled section says more.
  const explained = findings.some((f) => f.severity === "error" || f.rule === "unknown-key")
  return hasTokens || explained ? null : noTokens("The token block at the top doesn't have any tokens yet.")
}

// --- explaining a finding ---------------------------------------------------

/**
 * The rule name we show and record: only ever one from our own lists. The
 * linter gives no rule name to the problems it finds while reading values, so
 * those are named from its message. The message itself is never recorded.
 */
function ruleOf(finding: Finding): Rule {
  const { rule, path = "", message } = finding
  if (rule) {
    const known = LINTER_RULES.find((name) => name === rule)
    if (!known) return "other"
    return known === "broken-ref" && message.includes("sub-token") ? "unknown-property" : known
  }
  if (message.includes("not a valid color")) return "invalid-color"
  if (/fontFamily$|fontWeight$/.test(path)) return "invalid-font"
  if (/invalid unit|not a valid dimension/.test(message)) return "invalid-length"
  if (/^Duplicate token|flattens to/.test(message)) return "duplicate-token"
  if (message.includes("not a recognized typography property")) return "unknown-property"
  if (/nesting depth|Unexpected error/.test(message)) return "unexpected-shape"
  return "other"
}

function explain(finding: Finding, text: string, system: DesignSystemState): BrandFinding {
  const rule = ruleOf(finding)
  const path = finding.path ?? ""
  const last = path.split(".").pop() ?? ""
  const make = (title: string, why: string, fix: string, diff: DiffLine[] = [], at = path): BrandFinding => ({
    severity: finding.severity === "error" ? "error" : "warning",
    rule,
    path: at || "DESIGN.md",
    title,
    why,
    fix,
    diff,
  })

  switch (rule) {
    case "invalid-color": {
      const value = finding.message.match(/^'(.*)' is not a valid color/s)?.[1] ?? ""
      // Only they know the right color, so there's no suggested change.
      return make(
        `“${last}” isn't a valid color`,
        "Tools need an exact value. A hex color is # followed by six digits, 0–9 or A–F.",
        /^#[0-9a-z]{6}$/i.test(value)
          ? "Fix the digit that isn't 0–9 or A–F."
          : "Replace it with a color, such as a hex value."
      )
    }

    case "broken-ref": {
      const ref = finding.message.match(/\{([\w.-]+)\}/)?.[1] ?? ""
      const [group = "", ...rest] = ref.split(".")
      const component = path.replace("components.", "")
      const found = findInBlock(text, path, `{${ref}}`)
      const property = found?.split(":")[0] ?? ""
      const closest = closestToken(system, group, rest.join("."))
      return make(
        `${component} points to a token that doesn't exist`,
        `{${ref}} isn't defined, so ${component} is missing ${
          { textColor: "its text color", backgroundColor: "its background" }[property] ?? "that value"
        }.`,
        closest
          ? `Point it to a token that exists. The closest name is “${closest}”.`
          : "Add the token, or point to one that exists.",
        found && closest ? [remove(found), add(found.replace(`{${ref}}`, `{${group}.${closest}}`))] : [],
        property ? `${path}.${property}` : path
      )
    }

    case "contrast-ratio": {
      const colors = finding.message.match(/textColor \((#[0-9a-f]{6,8})\) on backgroundColor \((#[0-9a-f]{6,8})\)/i)
      const name = path.replace("components.", "")
      const title = `Text on ${name} is hard to read`
      if (!colors) return make(title, finding.message, "Use a darker background or a different text color.")
      const [foreground, background] = [colors[1]!.slice(0, 7), colors[2]!.slice(0, 7)]
      const better = toHex(textOn(background)).toUpperCase()
      const current = findInBlock(text, path, "textColor:")
      return make(
        title,
        `${foreground.toUpperCase()} on ${background.toUpperCase()} is ${wcag(foreground, background).toFixed(2)}:1. Text needs at least 4.5:1 to pass WCAG AA.`,
        `Use ${better > "#8" ? "light" : "near-black"} text instead (${wcag(better, background).toFixed(1)}:1).`,
        current ? [remove(current), add(`textColor: "${better}"`)] : []
      )
    }

    case "missing-primary":
      return make(
        "No primary color",
        "Buttons and links take the primary color. Without one, we use a neutral dark.",
        "Name your main brand color “primary”.",
        [],
        "colors.primary"
      )

    case "missing-typography":
      return make(
        "No typography",
        "Without fonts, agents and your theme fall back to their own choices.",
        "Add a typography section with at least a heading and a body style. The sample shows the shape."
      )

    case "unknown-omission":
      return make(
        "“omitted” names a section we don't know",
        "It only works with the names of sections, such as spacing or rounded.",
        "Use the section's exact name, or remove it from “omitted”."
      )

    case "redundant-omission":
      return make(
        "“omitted” lists a section you've defined",
        "The section has tokens, so leaving it out has no effect.",
        "Remove it from “omitted”, or remove its tokens."
      )

    case "section-order":
      return make(
        "Sections are out of order",
        "Agents read the sections in a set order, so the same thing is always in the same place.",
        "Use this order, and skip any you don't need: Overview, Colors, Typography, Layout, Elevation & Depth, Shapes, Components, Do's and Don'ts."
      )

    case "unknown-key": {
      const suggestion = finding.message.match(/did you mean "([\w-]+)"/)?.[1]
      return make(
        `“${last}” isn't a section we know`,
        "Tools skip sections they don't recognize, so these values aren't used.",
        suggestion ? `Rename it to “${suggestion}”.` : "Rename it to a section from the spec, or remove it.",
        suggestion ? [remove(`${last}:`), add(`${suggestion}:`)] : []
      )
    }

    case "token-like-ignored":
      return make(
        `The values in “${last}” aren't used`,
        "They look like tokens, but tools only read colors, typography, spacing, rounded and components.",
        "Move them under one of those sections."
      )

    case "orphaned-tokens":
      return make(
        `“${last}” isn't used`,
        "Neither your components nor your theme use this color.",
        "Use it in a component, or leave it if it's there on purpose."
      )

    case "unknown-property":
      return make(
        `“${last}” isn't a property we know`,
        "Tools skip properties they don't recognize, so this value isn't used.",
        `Use one of these: ${finding.message.split(": ").pop()?.replace(/\.$/, "") ?? "the properties in the spec"}.`
      )

    case "invalid-length":
      return make(
        `“${last}” isn't a valid size`,
        "Sizes need a number and a unit, so every tool reads the same value.",
        "Use px, em or rem, such as 8px or 0.5rem."
      )

    case "invalid-font":
      return last === "fontWeight"
        ? make("This font weight isn't a number", "Font weights are numbers, so tools can match them.", "Use a number, such as 400 or 600.")
        : make("This font name looks like a color", "fontFamily has to be the name of a font.", "Replace it with the font's name, such as DM Sans.")

    case "duplicate-token":
      return make(
        `“${last}” is defined twice`,
        "Two tokens end up with the same name, so tools can't tell which one you mean.",
        "Rename one of them, or remove it."
      )

    case "unexpected-shape":
      return make(
        "Part of the token block has an unexpected shape",
        "A section holds something other than names and values, so we can't read it.",
        "Compare your token block with the sample."
      )

    default:
      return make("Check this part of your file", finding.message, "Compare it with the sample or the DESIGN.md spec.")
  }
}

// --- finding lines in the file ----------------------------------------------

const indentOf = (line: string) => line.length - line.trimStart().length

/** The lines under a token path, starting with the path's own line. */
function findBlock(text: string, path: string): string[] {
  const lines = text.split("\n")
  let start = -1
  let parentIndent = -1
  for (const key of path.split(".").filter(Boolean)) {
    const from = start + 1
    start = lines.findIndex((line, i) => {
      const name = line.trim().match(/^["']?([^"':]+)["']?\s*:/)?.[1]
      return i >= from && name === key && indentOf(line) > parentIndent
    })
    if (start === -1) return []
    parentIndent = indentOf(lines[start]!)
  }
  if (start === -1) return []
  const end = lines.findIndex((line, i) => i > start && line.trim() !== "" && indentOf(line) <= parentIndent)
  return lines.slice(start, end === -1 ? undefined : end)
}

function findInBlock(text: string, path: string, part: string): string | undefined {
  return findBlock(text, path).find((line) => line.includes(part))?.trim().slice(0, 200)
}

/** The token with nearly the same spelling. Without one, we don't guess. */
function closestToken(system: DesignSystemState, group: string, name: string): string | undefined {
  const groups: Record<string, ReadonlyMap<string, unknown>> = {
    colors: system.colors,
    typography: system.typography,
    rounded: system.rounded,
    spacing: system.spacing,
  }
  const names = [...(Object.hasOwn(groups, group) ? groups[group]!.keys() : [])]
  const near = names
    .map((candidate) => ({ candidate, distance: editDistance(candidate, name) }))
    .filter(({ distance }) => distance <= Math.max(1, Math.floor(name.length / 3)))
    .sort((a, b) => a.distance - b.distance)
  // Two equally close names would be a guess too.
  return near[0]?.distance === near[1]?.distance ? undefined : near[0]?.candidate
}

function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 20) return Infinity
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const current = [i]
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(
        previous[j]! + 1,
        current[j - 1]! + 1,
        previous[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)
      )
    }
    previous = current
  }
  return previous[b.length]!
}

// --- what looks good --------------------------------------------------------

function passes(system: DesignSystemState, findings: BrandFinding[], sections: string[]): string[] {
  const list = (items: Iterable<string>) => {
    const all = [...new Set(items)]
    return all.length > 6 ? `${all.slice(0, 6).join(", ")} and ${all.length - 6} more` : all.join(", ")
  }
  const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
  const result: string[] = []

  if (system.colors.has("primary")) result.push("Primary color found")
  if (system.typography.size > 0) {
    const fonts = list([...system.typography.values()].flatMap((s) => s.fontFamily ?? []))
    result.push(`${count(system.typography.size, "type style", "type styles")}${fonts ? `: ${fonts}` : ""}`)
  }
  if (system.rounded.size > 0) result.push(`Radius scale (${list(system.rounded.keys())})`)
  if (system.spacing.size > 0) result.push(`Spacing scale (${list(system.spacing.keys())})`)
  if (system.components.size > 0 && !findings.some((f) => f.rule === "broken-ref")) {
    result.push(`References resolve in ${count(system.components.size, "component", "components")}`)
  }
  if (sections.length > 0 && !findings.some((f) => f.rule === "section-order")) {
    result.push(`Guidance sections: ${list(sections)}`)
  }
  return result
}
