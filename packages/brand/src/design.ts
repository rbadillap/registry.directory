// Writing a DESIGN.md. A brand started from a preset or from scratch becomes a
// real DESIGN.md, so it's checked, previewed and saved exactly like an
// imported one.

import { parseColor, toHex } from "./color.ts"
import { fontName, type DesignTokens } from "./theme.ts"

export interface DesignInput {
  name: string
  /** DESIGN.md color name (primary, on-primary, neutral…) to CSS color. */
  colors: Record<string, string>
  headingFont: string
  bodyFont: string
  /** A CSS length, such as 10px or 0.625rem. */
  radius: string
}

/** A JSON string is also a valid YAML string, so no value can break the block. */
const quote = (value: string) => JSON.stringify(value)

/** One line of plain text: no line breaks, and nothing markdown would format. */
const plain = (value: string) =>
  value.replace(/\s+/g, " ").replace(/[^\p{L}\p{N} .,&'()_-]/gu, "").trim().slice(0, 60)

/**
 * The tokens writeDesignMd puts in the file, for a preview that doesn't need
 * the server. It matches what's saved, because both start here.
 */
export function designTokens(input: DesignInput): DesignTokens & { name: string } {
  return {
    name: plain(input.name) || "My brand",
    colors: Object.fromEntries(
      Object.entries(input.colors)
        .filter(([token, value]) => /^[a-z][a-z-]*$/.test(token) && parseColor(value))
        .map(([token, value]) => [token, toHex(value).toUpperCase()])
    ),
    fonts: {
      h1: fontName(input.headingFont) ?? "Inter",
      "body-md": fontName(input.bodyFont) ?? "Inter",
    },
    rounded: { md: input.radius },
  }
}

export function writeDesignMd(input: DesignInput): string {
  const { name, colors: values, fonts } = designTokens(input)
  const colors = Object.entries(values)
  const heading = fonts.h1!
  const body = fonts["body-md"]!

  return [
    "---",
    "version: alpha",
    `name: ${quote(name)}`,
    "colors:",
    ...colors.map(([token, value]) => `  ${token}: ${quote(value)}`),
    "typography:",
    "  h1:",
    `    fontFamily: ${quote(heading)}`,
    "    fontSize: 2.5rem",
    "    fontWeight: 600",
    "  body-md:",
    `    fontFamily: ${quote(body)}`,
    "    fontSize: 1rem",
    "rounded:",
    `  md: ${quote(input.radius)}`,
    "spacing:",
    "  sm: 8px",
    "  md: 16px",
    "---",
    "",
    "## Overview",
    "",
    `${name} uses ${heading === body ? heading : `${heading} for headings and ${body} for text`}.`,
    "",
    "## Colors",
    "",
    ...colors.map(([token, value]) => `- **${token}** (${value})`),
    "",
  ].join("\n")
}
