// Color math shared by the light mapping and the dark mode. Pure functions on
// culori alone: no Node and no DOM, so the browser, the server and the
// dark-mode skill's scripts all run this same code.

import {
  clampChroma,
  converter,
  modeA98,
  modeHsl,
  modeHwb,
  modeLab,
  modeLch,
  modeLrgb,
  modeOklab,
  modeOklch,
  modeP3,
  modeProphoto,
  modeRec2020,
  modeRgb,
  modeXyz50,
  modeXyz65,
  parse,
  useMode,
  wcagContrast,
  type Color,
} from "culori/fn"

// Only the color spaces CSS defines: hex, names, rgb(), hsl(), hwb(), lab(),
// lch(), oklab(), oklch() and color() in each of its spaces. culori/fn
// registers nothing by itself, so nothing else is bundled.
for (const mode of [
  modeRgb,
  modeLrgb,
  modeHsl,
  modeHwb,
  modeLab,
  modeLch,
  modeOklab,
  modeOklch,
  modeP3,
  modeA98,
  modeProphoto,
  modeRec2020,
  modeXyz50,
  modeXyz65,
])
  useMode(mode)

/** A color in OKLCH. `h` is 0 for grays, where hue has no meaning. */
export interface Oklch {
  l: number
  c: number
  h: number
}

const toOklch = converter("oklch")

/** Below this chroma a color reads as gray, so its hue says nothing. */
export const ACHROMATIC = 0.01

const round = (value: number, digits: number) => Number(value.toFixed(digits))

/** Any CSS color as OKLCH, or null when it isn't a color. Alpha is left out: see flatten. */
export function parseColor(value: string): Oklch | null {
  const parsed = parse(value)
  if (!parsed) return null
  const color = toOklch(parsed)
  if (!color || ![color.l, color.c].every(Number.isFinite)) return null
  return { l: color.l, c: color.c, h: Number.isFinite(color.h) ? (color.h as number) : 0 }
}

/** Like parseColor, for values already validated. Throws on anything else. */
export function toColor(value: string): Oklch {
  const color = parseColor(value)
  if (!color) throw new Error(`"${value}" isn't a color`)
  return color
}

/**
 * The CSS value we store and serve. Chroma is reduced until the color fits
 * sRGB (lightness and hue stay), so what we measure is what a screen shows.
 */
export function formatColor({ l, c, h }: Oklch): string {
  const fitted = clampChroma({ mode: "oklch", l, c, h }, "oklch")
  const chroma = round(fitted.c, 4)
  const hue = chroma === 0 ? 0 : round((((fitted.h ?? h) % 360) + 360) % 360, 2)
  return `oklch(${round(fitted.l, 4)} ${chroma} ${hue})`
}

const toRgb = converter("rgb")

/** sRGB as #rrggbb: each channel clipped to 0–1, then to the nearest of 256 steps. */
function hex(color: Color): string {
  const { r, g, b } = toRgb(color)
  const byte = (value: number) => Math.round(Math.min(1, Math.max(0, value || 0)) * 255)
  return `#${[r, g, b].map((value) => byte(value).toString(16).padStart(2, "0")).join("")}`
}

/** The color as the 8-bit hex a screen shows, for labels and color inputs. */
export function toHex(value: string): string {
  return hex(clampChroma({ mode: "oklch", ...toColor(value) }, "oklch"))
}

/**
 * A see-through color as it looks over a background. Solid colors come back
 * exactly as they were. shadcn's dark borders, such as oklch(1 0 0 / 10%),
 * would otherwise be measured as solid white.
 */
export function flatten(value: string, background: string): string {
  const alpha = parse(value)?.alpha ?? 1
  if (alpha >= 1) return value
  const over = toRgb(parse(toHex(value)))
  const under = toRgb(parse(toHex(background)))
  if (!over || !under) return value
  const mix = (a: number, b: number) => a * alpha + b * (1 - alpha)
  return hex({
    mode: "rgb",
    r: mix(over.r, under.r),
    g: mix(over.g, under.g),
    b: mix(over.b, under.b),
  })
}

/** WCAG 2 contrast ratio, from 1 to 21. */
export function wcag(a: string, b: string): number {
  return round(wcagContrast(toHex(a), toHex(b)), 2)
}

// What each kind of pair needs, from WCAG 2: all text 4.5:1, UI 3:1.
// Dividers aren't checked.
export const THRESHOLDS = {
  text: 4.5,
  ui: 3,
} as const

export type PairKind = keyof typeof THRESHOLDS

// What a color we derive aims for: a little above what WCAG needs, so a
// derived pair never lands right on the line. Checks still use THRESHOLDS.
export const TARGETS: Record<PairKind, number> = {
  text: 4.6,
  ui: 3.1,
}

/**
 * What derived body text aims for when the palette allows it. Our own goal,
 * not a standard: below it, body text aims for TARGETS.text, and a pair still
 * passes at THRESHOLDS.text.
 */
export const BODY_TEXT_TARGET = 7

/** Whether a color we derive reaches its target on this background. */
export function reaches(foreground: string, background: string, kind: PairKind): boolean {
  return wcag(flatten(foreground, background), background) >= TARGETS[kind]
}

/**
 * Body text for these surfaces, the first one first: 7:1 on all of them when
 * a lightness reaches it without changing the hue, otherwise text that reaches
 * the 4.6:1 target on the first surface.
 */
export function bodyTextOn(surfaces: readonly [string, ...string[]], start?: Oklch): string {
  const text = start ? formatColor(start) : textOn(surfaces[0])
  const seven = (value: string) =>
    surfaces.every((on) => wcag(flatten(value, on), on) >= BODY_TEXT_TARGET)
  return fitLightness(toColor(text), seven) ?? text
}

export interface Measure {
  wcag: number
  pass: boolean
}

/** Measures one color on another against what that kind of pair needs. */
export function measure(foreground: string, background: string, kind: PairKind): Measure {
  const ratio = wcag(flatten(foreground, background), background)
  return { wcag: ratio, pass: ratio >= THRESHOLDS[kind] }
}

/**
 * Text for a colored surface: near-black or near-white with a trace of the
 * surface's hue, whichever has the higher contrast. Falls back to pure black
 * or white when neither tinted version reaches the 4.6:1 target. The better of
 * black and white is always at least 4.58:1, so it always passes WCAG's 4.5:1.
 */
export function textOn(surface: string): string {
  const { c, h } = toColor(surface)
  const tint = Math.min(c, 0.012)
  const score = (text: string) => measure(text, surface, "text").wcag
  const best = (options: string[]) => options.reduce((a, b) => (score(b) > score(a) ? b : a))
  const tinted = best([
    formatColor({ l: 0.18, c: tint, h }),
    formatColor({ l: 0.985, c: tint / 2, h }),
  ])
  if (reaches(tinted, surface, "text")) return tinted
  return best([formatColor({ l: 0, c: 0, h: 0 }), formatColor({ l: 1, c: 0, h: 0 })])
}

/**
 * The closest lightness to the original that passes the test, or null if no
 * lightness does. Hue never moves; chroma only drops when sRGB can't show it.
 */
export function fitLightness(color: Oklch, passes: (value: string) => boolean): string | null {
  const exact = formatColor(color)
  if (passes(exact)) return exact
  const STEP = 0.0025
  for (let i = 1; i <= 1 / STEP; i++) {
    for (const l of [color.l + i * STEP, color.l - i * STEP]) {
      if (l < 0 || l > 1) continue
      const candidate = formatColor({ ...color, l })
      if (passes(candidate)) return candidate
    }
  }
  return null
}
