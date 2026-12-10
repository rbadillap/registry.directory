// A project's light colors, read from the :root block of its CSS.

import { parseColor } from "./color.ts"
import { isThemeToken, type ThemeColors } from "./tokens.ts"

/**
 * The theme colors in the CSS's `:root` blocks. Later ones win, as in CSS, and
 * blocks inside @media or @supports don't count: they only apply sometimes.
 */
export function readRootColors(css: string): Partial<ThemeColors> {
  const variables = readRootVariables(css)
  const colors: Partial<ThemeColors> = {}
  for (const name of variables.keys()) {
    const token = name.slice(2)
    const value = isThemeToken(token) ? resolve(name, variables) : null
    if (value && isThemeToken(token)) colors[token] = value
  }
  return colors
}

function readRootVariables(css: string): Map<string, string> {
  const variables = new Map<string, string>()
  const open: string[] = []
  let text = ""

  const declare = () => {
    const match = text.match(/^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/)
    const inRoot = open.at(-1)?.split(",").some((selector) => selector.trim() === ":root")
    const always = !open.some((prelude) => /^@(media|supports|container)\b/.test(prelude))
    if (match && inRoot && always) variables.set(match[1]!, match[2]!)
    text = ""
  }

  for (const character of css.replace(/\/\*[\s\S]*?\*\//g, "")) {
    if (character === "{") {
      open.push(text.trim())
      text = ""
    } else if (character === "}") {
      declare()
      open.pop()
    } else if (character === ";") {
      declare()
    } else {
      text += character
    }
  }
  return variables
}

function resolve(name: string, variables: Map<string, string>, seen = new Set<string>()): string | null {
  const value = variables.get(name)
  if (value === undefined || seen.has(name)) return null
  const reference = value.match(/^var\(\s*(--[\w-]+)\s*\)$/)?.[1]
  if (reference) return resolve(reference, variables, seen.add(name))
  if (parseColor(value)) return value
  // Older shadcn themes hold bare HSL channels: "222.2 84% 4.9%".
  const hsl = `hsl(${value})`
  return /^[\d.]+(deg)?\s+[\d.]+%\s+[\d.]+%$/.test(value) && parseColor(hsl) ? hsl : null
}
