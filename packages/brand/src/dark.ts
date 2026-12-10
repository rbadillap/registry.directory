// Dark mode from a brand's light colors. Three parameters go in, and every
// color comes out computed and measured: the same inputs always give the same
// output. Pure functions on culori alone, so the Dashboard runs this in the
// browser for its live preview and the dark-mode skill bundles it as scripts.

import {
  ACHROMATIC,
  bodyTextOn,
  fitLightness,
  formatColor,
  measure,
  parseColor,
  reaches,
  textOn,
  THRESHOLDS,
  toColor,
  type Measure,
  type Oklch,
  type PairKind,
} from "./color.ts"
import { isThemeToken, type ThemeColors, type ThemeToken } from "./tokens.ts"

export { THEME_TOKENS, isThemeToken, type ThemeColors, type ThemeToken } from "./tokens.ts"

export interface DarkParams {
  /** "Brand intensity": how much of the brand's chroma survives in dark. */
  vividness: number
  /** "Gray tone": the lean of the grays. Without a hue, the brand's own. */
  neutralTint: { hue?: number; chroma: number }
  /** "Darkness": the background's lightness, and the step between surfaces. */
  depth: { background: number; step: number }
}

/** The three parameters with their ranges and defaults, as JSON Schema. */
export const darkParamsSchema = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "Dark mode parameters",
  type: "object",
  additionalProperties: false,
  properties: {
    vividness: {
      description: "Brand intensity: multiplier on the brand's OKLCH chroma.",
      type: "number",
      minimum: 0.6,
      maximum: 1,
      default: 0.8,
    },
    neutralTint: {
      description: "Gray tone: the hue and chroma of the grays.",
      type: "object",
      additionalProperties: false,
      properties: {
        hue: {
          description: "OKLCH hue. Leave it out to use the brand's hue.",
          type: "number",
          minimum: 0,
          maximum: 360,
        },
        chroma: { type: "number", minimum: 0, maximum: 0.03, default: 0.012 },
      },
    },
    depth: {
      description: "Darkness: the background's OKLCH lightness and the step between surfaces.",
      type: "object",
      additionalProperties: false,
      properties: {
        background: { type: "number", minimum: 0.13, maximum: 0.22, default: 0.16 },
        step: { type: "number", minimum: 0.03, maximum: 0.06, default: 0.04 },
      },
    },
  },
} as const

const LIMITS = {
  vividness: darkParamsSchema.properties.vividness,
  hue: darkParamsSchema.properties.neutralTint.properties.hue,
  chroma: darkParamsSchema.properties.neutralTint.properties.chroma,
  background: darkParamsSchema.properties.depth.properties.background,
  step: darkParamsSchema.properties.depth.properties.step,
}

export const DEFAULT_DARK_PARAMS: DarkParams = {
  vividness: LIMITS.vividness.default,
  neutralTint: { chroma: LIMITS.chroma.default },
  depth: { background: LIMITS.background.default, step: LIMITS.step.default },
}

function record(value: unknown, path: string, keys: readonly string[]): Record<string, unknown> {
  if (value === undefined) return {}
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${path} must be an object`)
  }
  const unknown = Object.keys(value).find((key) => !keys.includes(key))
  if (unknown) throw new Error(`${path} doesn't have "${unknown}"`)
  return value as Record<string, unknown>
}

function within(value: unknown, path: string, limits: { minimum: number; maximum: number }): number {
  if (typeof value !== "number" || !(value >= limits.minimum && value <= limits.maximum)) {
    throw new Error(`${path} must be a number from ${limits.minimum} to ${limits.maximum}`)
  }
  return value
}

/**
 * Only the values someone chose. This is what's saved, so whatever is missing
 * keeps following the defaults, and the hue keeps following the brand.
 */
export interface DarkChoices {
  vividness?: number
  neutralTint?: { hue?: number; chroma?: number }
  depth?: { background?: number; step?: number }
}

/** The values in a group that were given, checked. Undefined when there are none. */
function chosen<Name extends string>(
  values: Record<string, unknown>,
  path: string,
  limits: Record<Name, { minimum: number; maximum: number }>
): Partial<Record<Name, number>> | undefined {
  const result: Partial<Record<Name, number>> = {}
  for (const name of Object.keys(limits) as Name[]) {
    const value = values[name]
    if (value !== undefined) result[name] = within(value, `${path}${name}`, limits[name])
  }
  return Object.keys(result).length > 0 ? result : undefined
}

/**
 * Checks choices from outside and adds nothing: no defaults, no calculated
 * hue. Throws when one is out of range.
 */
export function parseDarkChoices(input: unknown): DarkChoices {
  const root = record(input, "params", ["vividness", "neutralTint", "depth"])
  const intensity = chosen(root, "", { vividness: LIMITS.vividness })
  const neutralTint = chosen(record(root.neutralTint, "neutralTint", ["hue", "chroma"]), "neutralTint.", {
    hue: LIMITS.hue,
    chroma: LIMITS.chroma,
  })
  const depth = chosen(record(root.depth, "depth", ["background", "step"]), "depth.", {
    background: LIMITS.background,
    step: LIMITS.step,
  })
  return { ...intensity, ...(neutralTint && { neutralTint }), ...(depth && { depth }) }
}

/**
 * Checks parameters from outside and fills in the defaults, to calculate
 * colors. Never save the result: save parseDarkChoices's instead.
 */
export function parseDarkParams(input: unknown): DarkParams {
  const { vividness, neutralTint, depth } = parseDarkChoices(input)
  return {
    vividness: vividness ?? DEFAULT_DARK_PARAMS.vividness,
    neutralTint: { ...DEFAULT_DARK_PARAMS.neutralTint, ...neutralTint },
    depth: { ...DEFAULT_DARK_PARAMS.depth, ...depth },
  }
}

/** Whether two sets of choices are the same. A default someone chose counts as a choice. */
export function sameChoices(a: DarkChoices, b: DarkChoices): boolean {
  return (
    a.vividness === b.vividness &&
    a.neutralTint?.hue === b.neutralTint?.hue &&
    a.neutralTint?.chroma === b.neutralTint?.chroma &&
    a.depth?.background === b.depth?.background &&
    a.depth?.step === b.depth?.step
  )
}

/** Whether two sets of pinned colors are the same. */
export function sameOverrides(a: DarkOverrides, b: DarkOverrides): boolean {
  const tokens = Object.keys(a) as ThemeToken[]
  return tokens.length === Object.keys(b).length && tokens.every((token) => a[token] === b[token])
}

export type DarkOverrides = Partial<ThemeColors>

/** Checks overrides from outside: known tokens, real colors. Values are kept exactly as given. */
export function parseOverrides(input: unknown): DarkOverrides {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new Error("overrides must be an object")
  }
  for (const [token, value] of Object.entries(input)) {
    if (!isThemeToken(token)) throw new Error(`"${token}" isn't a theme color`)
    if (typeof value !== "string" || value.length > 100 || !parseColor(value)) {
      throw new Error(`"${token}" needs a color`)
    }
  }
  return input as DarkOverrides
}

// --- check ------------------------------------------------------------------

interface PairSpec {
  foreground: ThemeToken
  background: ThemeToken
  kind: PairKind
}

const pair = (foreground: ThemeToken, background: ThemeToken, kind: PairKind): PairSpec => ({
  foreground,
  background,
  kind,
})

/** Every pair we measure, in both modes. Dividers (border) aren't checked. */
export const PAIRS: readonly PairSpec[] = [
  pair("foreground", "background", "text"),
  pair("card-foreground", "card", "text"),
  pair("popover-foreground", "popover", "text"),
  pair("primary-foreground", "primary", "text"),
  pair("secondary-foreground", "secondary", "text"),
  pair("accent-foreground", "accent", "text"),
  pair("muted-foreground", "background", "text"),
  pair("muted-foreground", "card", "text"),
  pair("muted-foreground", "popover", "text"),
  pair("muted-foreground", "muted", "text"),
  pair("destructive", "background", "text"),
  pair("primary", "background", "ui"),
  pair("input", "background", "ui"),
  pair("ring", "background", "ui"),
]

export interface CheckedPair extends PairSpec, Measure {
  mode: "light" | "dark"
  /** The WCAG ratio this pair needs: 4.5 for text, 3 for UI. */
  threshold: number
}

/** Measures every pair in both modes against the threshold that applies to it. */
export function check({ light, dark }: { light: ThemeColors; dark: ThemeColors }): CheckedPair[] {
  return (["light", "dark"] as const).flatMap((mode) => {
    const colors = mode === "light" ? light : dark
    return PAIRS.map((spec) => ({
      mode,
      ...spec,
      ...measure(colors[spec.foreground], colors[spec.background], spec.kind),
      threshold: THRESHOLDS[spec.kind],
    }))
  })
}

// --- suggest ----------------------------------------------------------------

export interface DarkNote {
  token: ThemeToken
  /** Its lightness moved, its chroma didn't fit sRGB, or a pair doesn't pass. */
  kind: "moved" | "gamut" | "fails"
  message: string
}

export interface DarkSuggestion {
  dark: ThemeColors
  notes: DarkNote[]
}

/** From this chroma up, a color is a brand color. Below it, a tinted surface. */
const BRAND_CHROMA = 0.06

/** How many steps above the background each surface sits. */
const ELEVATION = { card: 1, popover: 2, muted: 3 } as const

/** The hue the grays lean to: the brand's, or the background's when the brand is gray. */
export function brandHue(light: ThemeColors): number | null {
  for (const token of ["primary", "background"] as const) {
    const color = toColor(light[token])
    if (color.c >= ACHROMATIC) return color.h
  }
  return null
}

export function suggest({
  light,
  params,
  overrides = {},
}: {
  light: ThemeColors
  params: DarkParams
  overrides?: DarkOverrides
}): DarkSuggestion {
  const { vividness, neutralTint, depth } = params
  const changes: DarkNote[] = []

  const hue = neutralTint.hue ?? brandHue(light)
  // A gray brand has no hue to lean to, so its grays stay neutral.
  const tint = hue === null ? 0 : neutralTint.chroma
  const gray = (l: number, chroma = tint) => formatColor({ l, c: chroma, h: hue ?? 0 })
  const surface = (steps: number) => gray(depth.background + steps * depth.step)

  const background = surface(0)
  const card = surface(ELEVATION.card)
  const popover = surface(ELEVATION.popover)
  const muted = surface(ELEVATION.muted)
  // Body text aims for 7:1 on every surface it goes on, when a lightness can.
  const foreground = bodyTextOn([background, card, popover], {
    l: 0.97,
    c: Math.min(tint, 0.008),
    h: hue ?? 0,
  })

  /** The smallest lightness move that makes the color pass. Says what changed. */
  const fit = (
    token: ThemeToken,
    color: Oklch,
    passes: (value: string) => boolean,
    reason = "it stands out on dark"
  ): string => {
    const start = formatColor(color)
    const result = fitLightness(color, passes) ?? start
    const fitted = toColor(result)
    if (result !== start && fitted.l !== toColor(start).l) {
      changes.push({
        token,
        kind: "moved",
        message: `${token}: lightness moved from ${toColor(start).l.toFixed(2)} to ${fitted.l.toFixed(2)} so ${reason}.`,
      })
    }
    // Anything smaller is rounding, and nobody could see it.
    if (color.c - fitted.c > 0.002) {
      changes.push({
        token,
        kind: "gamut",
        message: `${token}: chroma lowered from ${color.c.toFixed(3)} to ${fitted.c.toFixed(3)}, the most sRGB can show at this lightness.`,
      })
    }
    return result
  }

  // A brand color keeps its hue. Its chroma always follows `vividness`, and
  // its lightness stays exact unless it doesn't stand out from the background
  // or its own text doesn't pass on it. If no lightness does both, that's
  // reported below.
  const brand = (token: ThemeToken): string => {
    const source = toColor(light[token])
    return fit(
      token,
      { ...source, c: source.c * vividness },
      (value) => reaches(value, background, "ui") && reaches(textOn(value), value, "text"),
      "it stands out on dark and its text passes on it"
    )
  }

  // Secondary and accent can be brand colors or quiet surfaces; each keeps its part.
  const filled = (token: "secondary" | "accent"): { base: string; text: string } => {
    const source = toColor(light[token])
    if (source.c >= BRAND_CHROMA) {
      const base = brand(token)
      return { base, text: textOn(base) }
    }
    return {
      base: formatColor({
        l: depth.background + ELEVATION.muted * depth.step,
        c: source.c < ACHROMATIC ? tint : source.c * vividness,
        h: source.c < ACHROMATIC ? (hue ?? 0) : source.h,
      }),
      text: foreground,
    }
  }

  const primary = brand("primary")
  const secondary = filled("secondary")
  const accent = filled("accent")

  const computed: ThemeColors = {
    background,
    foreground,
    card,
    "card-foreground": foreground,
    popover,
    "popover-foreground": foreground,
    primary,
    "primary-foreground": textOn(primary),
    secondary: secondary.base,
    "secondary-foreground": secondary.text,
    muted,
    "muted-foreground": fitLightness(
      { l: 0.72, c: tint, h: hue ?? 0 },
      (value) => [background, card, popover, muted].every((on) => reaches(value, on, "text"))
    ) ?? foreground,
    accent: accent.base,
    "accent-foreground": accent.text,
    destructive: fit("destructive", toColor(light.destructive), (value) =>
      reaches(value, background, "text")
    ),
    // Dividers aren't checked: one step above muted, so it shows on every surface.
    border: gray(depth.background + (ELEVATION.muted + 1) * depth.step),
    input: fitLightness(
      { l: depth.background + ELEVATION.muted * depth.step, c: tint, h: hue ?? 0 },
      (value) => reaches(value, background, "ui")
    ) ?? muted,
    ring: primary,
  }

  // Overrides go last, exactly as the person set them.
  const dark: ThemeColors = { ...computed, ...overrides }

  // What we calculated for a pinned color isn't used, so there's nothing to say.
  const notes = changes.filter(({ token }) => overrides[token] === undefined)
  for (const p of check({ light, dark })) {
    if (p.mode === "light" || p.pass) continue
    notes.push({
      token: p.foreground,
      kind: "fails",
      message: `${p.foreground} on ${p.background} is ${p.wcag.toFixed(2)}:1. It needs ${p.threshold}:1.`,
    })
  }
  return { dark, notes }
}
