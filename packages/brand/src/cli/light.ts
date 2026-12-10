// light.mjs --design DESIGN.md | --css <file>  →  { light, derived }

import { lint } from "@google/design.md/linter"
import { readRootColors } from "../css.ts"
import { completeColors, readTokens, THEME_TOKENS, toLightTheme } from "../theme.ts"
import { readText, run } from "./run.ts"

run(["design", "css"], ({ design, css }) => {
  if (Boolean(design) === Boolean(css)) throw new Error("Use one of: --design DESIGN.md or --css <file>")

  if (css) {
    const given = readRootColors(readText(css))
    if (!given.primary && !given.background) {
      throw new Error(`${css} has no --primary or --background color in :root`)
    }
    return {
      light: completeColors(given),
      derived: THEME_TOKENS.filter((token) => given[token] === undefined),
    }
  }

  const { designSystem, findings } = lint(readText(design!))
  if (designSystem.colors.size === 0) {
    const reason = findings.find((finding) => finding.severity !== "info")?.message
    throw new Error(`${design} has no colors we can read. ${reason ?? ""}`.trim())
  }
  const { colors, sources } = toLightTheme(readTokens(designSystem))
  return { light: colors, derived: THEME_TOKENS.filter((token) => sources[token] === null) }
})
