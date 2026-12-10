// What the dark-mode skill's scripts share: reading options and files,
// printing JSON, and failing with a message an agent can act on.

import { readFileSync } from "node:fs"
import { parseArgs } from "node:util"
import { parseColor } from "../color.ts"
import { THEME_TOKENS, type ThemeColors } from "../tokens.ts"

/** Runs a script: its result goes to stdout as JSON, and an error to stderr. */
export function run<Name extends string>(
  names: readonly Name[],
  script: (options: Partial<Record<Name, string>>) => unknown
) {
  try {
    const options = Object.fromEntries(names.map((name) => [name, { type: "string" as const }]))
    const { values } = parseArgs({ options, strict: true })
    console.log(JSON.stringify(script(values as Partial<Record<Name, string>>), null, 2))
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
    process.exitCode = 1
  }
}

export function required(value: string | undefined, name: string): string {
  if (!value) throw new Error(`--${name} <file> is required`)
  return value
}

export function readText(path: string): string {
  try {
    return readFileSync(path, "utf8")
  } catch {
    throw new Error(`Can't read ${path}`)
  }
}

export function readJson(path: string): unknown {
  try {
    return JSON.parse(readText(path))
  } catch (error) {
    throw error instanceof SyntaxError ? new Error(`${path} isn't valid JSON`) : error
  }
}

/** The colors another script printed under `key`, checked. */
export function readColors(path: string, key: "light" | "dark"): ThemeColors {
  const colors = (readJson(path) as Record<string, Record<string, unknown>> | null)?.[key]
  for (const token of THEME_TOKENS) {
    const value = colors?.[token]
    if (typeof value !== "string" || !parseColor(value)) {
      throw new Error(`${path} needs a color for ${key}.${token}`)
    }
  }
  return colors as ThemeColors
}
