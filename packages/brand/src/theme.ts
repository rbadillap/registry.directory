// DESIGN.md tokens to shadcn's light theme. Colors the file defines are used
// exactly; the rest are derived from its palette, measured, and marked as
// derived so nobody mistakes our guess for their brand.

import {
  ACHROMATIC,
  fitLightness,
  flatten,
  formatColor,
  parseColor,
  bodyTextOn,
  reaches,
  textOn,
  toColor,
} from "./color.ts"
import { THEME_TOKENS, type ThemeColors, type ThemeToken } from "./tokens.ts"

export { THEME_TOKENS, isThemeToken, type ThemeColors, type ThemeToken } from "./tokens.ts"

/** The parts of a DESIGN.md the theme uses, already resolved to plain values. */
export interface DesignTokens {
  name?: string
  /** Token name to CSS color. */
  colors: Record<string, string>
  /** Style name to its font family. */
  fonts: Record<string, string>
  /** Scale level to CSS length. */
  rounded: Record<string, string>
}

/** The part of the DESIGN.md linter's result we read, so this doesn't depend on it. */
export interface ResolvedDesign {
  name?: string | undefined
  colors: ReadonlyMap<string, { hex: string }>
  typography: ReadonlyMap<string, { fontFamily?: string | undefined }>
  rounded: ReadonlyMap<string, { value: number; unit: string }>
}

/**
 * The plain values our theme needs, out of the linter's result. The Dashboard
 * and the dark-mode skill both come through here, so they always agree.
 */
export function readTokens(design: ResolvedDesign): DesignTokens {
  return {
    name: typeof design.name === "string" ? design.name : undefined,
    colors: Object.fromEntries([...design.colors].map(([name, { hex }]) => [name, hex])),
    fonts: Object.fromEntries(
      [...design.typography].flatMap(([name, { fontFamily }]) =>
        typeof fontFamily === "string" ? [[name, fontFamily]] : []
      )
    ),
    rounded: Object.fromEntries(
      [...design.rounded].map(([name, { value, unit }]) => [name, `${value}${unit}`])
    ),
  }
}

export interface LightTheme {
  colors: ThemeColors
  /** Each color's token in the file, or null when we derived it. */
  sources: Record<ThemeToken, string | null>
  radius: string
  /** Font families by name. They're named in the theme, never installed. */
  fonts: { heading: string | null; body: string | null }
}

/**
 * The file's color names that can fill each variable, first match wins.
 * `neutral` only fills the background when it's light enough: see USABLE.
 */
export const COLOR_SOURCES: Partial<Record<ThemeToken, readonly string[]>> = {
  background: ["background", "surface", "neutral"],
  foreground: ["on-surface", "on-background"],
  primary: ["primary"],
  "primary-foreground": ["on-primary"],
  secondary: ["secondary"],
  "secondary-foreground": ["on-secondary"],
  accent: ["tertiary"],
  "accent-foreground": ["on-tertiary"],
  card: ["surface-container"],
  destructive: ["error"],
}

/** The lightest a `neutral` can be and still be too dark for the page. */
export const NEUTRAL_BACKGROUND_MIN_L = 0.9

/** Extra conditions for a file's color to fill a variable. */
const USABLE: Partial<Record<ThemeToken, Partial<Record<string, (value: string) => boolean>>>> = {
  background: { neutral: (value) => toColor(value).l >= NEUTRAL_BACKGROUND_MIN_L },
}

const DEFAULT_PRIMARY = "oklch(0.205 0 0)"
const DEFAULT_DESTRUCTIVE = "oklch(0.577 0.245 27.33)"
export const DEFAULT_RADIUS = "0.625rem"

const FONT_NAME = /^[\p{L}\p{N} _-]{1,60}$/u
const LENGTH = /^(?:\d+\.?\d*|\.\d+)(?:px|rem|em)$/

/**
 * The first family in a font stack, or null when it isn't a plain name. The
 * name ends up in CSS, so nothing that could end a declaration gets through.
 */
export function fontName(value: string | undefined): string | null {
  const first = value?.split(",")[0]?.trim().replace(/^["']|["']$/g, "").trim()
  return first && FONT_NAME.test(first) ? first : null
}

/** A color as it looks on the page, in the form we store. */
function solid(value: string, page: string): string {
  return formatColor(toColor(flatten(value, page)))
}

export function toLightTheme(tokens: DesignTokens): LightTheme {
  const given: Partial<ThemeColors> = {}
  const sources = Object.fromEntries(THEME_TOKENS.map((t) => [t, null])) as LightTheme["sources"]

  for (const [token, names] of Object.entries(COLOR_SOURCES) as [ThemeToken, readonly string[]][]) {
    const name = names.find(
      (candidate) =>
        Object.hasOwn(tokens.colors, candidate) &&
        parseColor(tokens.colors[candidate]!) &&
        (USABLE[token]?.[candidate]?.(tokens.colors[candidate]!) ?? true)
    )
    if (!name) continue
    given[token] = tokens.colors[name]!
    sources[token] = name
  }

  return {
    colors: completeColors(given),
    sources,
    radius: pickRadius(tokens.rounded),
    fonts: pickFonts(tokens.fonts),
  }
}

/** Fills in the variables that are missing. The ones given stay as they are. */
export function completeColors(given: Partial<ThemeColors>): ThemeColors {
  const page = given.background ? solid(given.background, "#ffffff") : "#ffffff"
  const colors = Object.fromEntries(
    Object.entries(given).map(([token, value]) => [token, solid(value, page)])
  ) as Partial<ThemeColors>
  if (given.background) colors.background = page

  const derive = (token: ThemeToken, value: () => string) => (colors[token] ??= value())

  const primary = derive("primary", () => DEFAULT_PRIMARY)
  const brand = toColor(primary)
  const hue = brand.c >= ACHROMATIC ? brand.h : 0
  const trace = brand.c >= ACHROMATIC ? 0.006 : 0

  const background = derive("background", () => formatColor({ l: 0.99, c: trace / 2, h: hue }))
  const paper = toColor(background)
  // Which way "away from the background" is, so a dark page still works.
  const away = paper.l >= 0.5 ? -1 : 1
  const shade = (amount: number) => formatColor({ ...paper, l: paper.l + away * amount })

  // Body text aims for 7:1 when the palette allows it.
  const foreground = derive("foreground", () => bodyTextOn([background]))
  const card = derive("card", () =>
    formatColor({ ...paper, l: away < 0 ? Math.min(1, paper.l + 0.015) : paper.l + 0.04 })
  )
  // Text the file chose for the page also goes on the card, when it reads there.
  derive("card-foreground", () =>
    reaches(foreground, card, "text") ? foreground : bodyTextOn([card])
  )
  derive("popover", () => card)
  derive("popover-foreground", () => colors["card-foreground"]!)
  derive("primary-foreground", () => textOn(primary))
  const secondary = derive("secondary", () => shade(0.04))
  derive("secondary-foreground", () =>
    reaches(foreground, secondary, "text") ? foreground : textOn(secondary)
  )
  const muted = derive("muted", () => shade(0.03))
  derive("muted-foreground", () =>
    fitLightness({ l: paper.l + away * 0.48, c: trace, h: hue }, (value) =>
      [background, card, colors.popover!, muted].every((on) => reaches(value, on, "text"))
    ) ?? foreground
  )
  const accent = derive("accent", () => shade(0.055))
  derive("accent-foreground", () =>
    reaches(foreground, accent, "text") ? foreground : textOn(accent)
  )
  derive("destructive", () =>
    fitLightness(toColor(DEFAULT_DESTRUCTIVE), (value) =>
      reaches(value, background, "text")
    ) ?? DEFAULT_DESTRUCTIVE
  )
  // Dividers aren't checked.
  derive("border", () => shade(0.1))
  derive("input", () =>
    fitLightness({ ...paper, l: paper.l + away * 0.3 }, (value) =>
      reaches(value, background, "ui")
    ) ?? shade(0.45)
  )
  derive("ring", () =>
    fitLightness(brand, (value) => reaches(value, background, "ui")) ?? foreground
  )

  return colors as ThemeColors
}

function pickRadius(rounded: Record<string, string>): string {
  const value = rounded.md ?? rounded.DEFAULT ?? rounded.lg ?? rounded.sm
  return value && LENGTH.test(value) ? value : DEFAULT_RADIUS
}

function pickFonts(fonts: Record<string, string>): LightTheme["fonts"] {
  const find = (names: RegExp) => {
    const match = Object.entries(fonts).find(([name]) => names.test(name))
    return fontName(match?.[1])
  }
  const body = find(/^(body|text|paragraph)/i)
  const heading = find(/^(h[1-6]|display|headline|heading|title)/i)
  return { heading: heading ?? body, body: body ?? heading }
}
