// shadcn's presets as a starting point for a brand. The color values and the
// code format come from shadcn/ui, MIT licensed, read at
// github.com/shadcn-ui/ui/tree/c1ead5c92572ce6e95dc7bb3221feaf2b3aa59a7
// (apps/v4/registry/themes.ts and packages/registry/src/preset/preset.ts).
// They're kept here because nothing in production fetches a registry.

/** The parts of shadcn's neutral palettes a DESIGN.md can hold. */
interface BaseColor {
  background: string
  foreground: string
  primary: string
  primaryForeground: string
  secondary: string
  accent: string
}

const WHITE = "oklch(1 0 0)"

export const BASE_COLORS = {
  neutral: {
    background: WHITE,
    foreground: "oklch(0.145 0 0)",
    primary: "oklch(0.205 0 0)",
    primaryForeground: "oklch(0.985 0 0)",
    secondary: "oklch(0.97 0 0)",
    accent: "oklch(0.97 0 0)",
  },
  stone: {
    background: WHITE,
    foreground: "oklch(0.147 0.004 49.25)",
    primary: "oklch(0.216 0.006 56.043)",
    primaryForeground: "oklch(0.985 0.001 106.423)",
    secondary: "oklch(0.97 0.001 106.424)",
    accent: "oklch(0.97 0.001 106.424)",
  },
  zinc: {
    background: WHITE,
    foreground: "oklch(0.141 0.005 285.823)",
    primary: "oklch(0.21 0.006 285.885)",
    primaryForeground: "oklch(0.985 0 0)",
    secondary: "oklch(0.967 0.001 286.375)",
    accent: "oklch(0.967 0.001 286.375)",
  },
  mauve: {
    background: WHITE,
    foreground: "oklch(0.145 0.008 326)",
    primary: "oklch(0.212 0.019 322.12)",
    primaryForeground: "oklch(0.985 0 0)",
    secondary: "oklch(0.96 0.003 325.6)",
    accent: "oklch(0.96 0.003 325.6)",
  },
  olive: {
    background: WHITE,
    foreground: "oklch(0.153 0.006 107.1)",
    primary: "oklch(0.228 0.013 107.4)",
    primaryForeground: "oklch(0.988 0.003 106.5)",
    secondary: "oklch(0.966 0.005 106.5)",
    accent: "oklch(0.966 0.005 106.5)",
  },
  mist: {
    background: WHITE,
    foreground: "oklch(0.148 0.004 228.8)",
    primary: "oklch(0.218 0.008 223.9)",
    primaryForeground: "oklch(0.987 0.002 197.1)",
    secondary: "oklch(0.963 0.002 197.1)",
    accent: "oklch(0.963 0.002 197.1)",
  },
  taupe: {
    background: WHITE,
    foreground: "oklch(0.147 0.004 49.3)",
    primary: "oklch(0.214 0.009 43.1)",
    primaryForeground: "oklch(0.986 0.002 67.8)",
    secondary: "oklch(0.96 0.002 17.2)",
    accent: "oklch(0.96 0.002 17.2)",
  },
} as const satisfies Record<string, BaseColor>

export type BaseColorName = keyof typeof BASE_COLORS

/** shadcn's color themes: the primary color and the text on it. */
export const COLOR_THEMES = {
  amber: ["oklch(0.555 0.163 48.998)", "oklch(0.987 0.022 95.277)"],
  blue: ["oklch(0.488 0.243 264.376)", "oklch(0.97 0.014 254.604)"],
  cyan: ["oklch(0.52 0.105 223.128)", "oklch(0.984 0.019 200.873)"],
  emerald: ["oklch(0.508 0.118 165.612)", "oklch(0.979 0.021 166.113)"],
  fuchsia: ["oklch(0.518 0.253 323.949)", "oklch(0.977 0.017 320.058)"],
  green: ["oklch(0.527 0.154 150.069)", "oklch(0.982 0.018 155.826)"],
  indigo: ["oklch(0.457 0.24 277.023)", "oklch(0.962 0.018 272.314)"],
  lime: ["oklch(0.841 0.238 128.85)", "oklch(0.405 0.101 131.063)"],
  orange: ["oklch(0.553 0.195 38.402)", "oklch(0.98 0.016 73.684)"],
  pink: ["oklch(0.525 0.223 3.958)", "oklch(0.971 0.014 343.198)"],
  purple: ["oklch(0.496 0.265 301.924)", "oklch(0.977 0.014 308.299)"],
  red: ["oklch(0.505 0.213 27.518)", "oklch(0.971 0.013 17.38)"],
  rose: ["oklch(0.514 0.222 16.935)", "oklch(0.969 0.015 12.422)"],
  sky: ["oklch(0.5 0.134 242.749)", "oklch(0.977 0.013 236.62)"],
  teal: ["oklch(0.511 0.096 186.391)", "oklch(0.984 0.014 180.72)"],
  violet: ["oklch(0.491 0.27 292.581)", "oklch(0.969 0.016 293.756)"],
  yellow: ["oklch(0.852 0.199 91.936)", "oklch(0.421 0.095 57.708)"],
} as const

export type ColorThemeName = keyof typeof COLOR_THEMES

// Color themes set their own secondary, whatever the base color.
const COLOR_THEME_SECONDARY = "oklch(0.967 0.001 286.375)"

export type ThemeName = BaseColorName | ColorThemeName

/** shadcn's radius options, as CSS lengths. */
export const RADII = {
  default: "0.625rem",
  none: "0px",
  small: "0.45rem",
  medium: "0.625rem",
  large: "0.875rem",
} as const

export type RadiusName = keyof typeof RADII

/** shadcn's preset fonts, by the name people know them by. */
export const FONTS = {
  inter: "Inter",
  "noto-sans": "Noto Sans",
  "nunito-sans": "Nunito Sans",
  figtree: "Figtree",
  roboto: "Roboto",
  raleway: "Raleway",
  "dm-sans": "DM Sans",
  "public-sans": "Public Sans",
  outfit: "Outfit",
  "jetbrains-mono": "JetBrains Mono",
  geist: "Geist",
  "geist-mono": "Geist Mono",
  lora: "Lora",
  merriweather: "Merriweather",
  "playfair-display": "Playfair Display",
  "noto-serif": "Noto Serif",
  "roboto-slab": "Roboto Slab",
  oxanium: "Oxanium",
  manrope: "Manrope",
  "space-grotesk": "Space Grotesk",
  montserrat: "Montserrat",
  "ibm-plex-sans": "IBM Plex Sans",
  "source-sans-3": "Source Sans 3",
  "instrument-sans": "Instrument Sans",
  "eb-garamond": "EB Garamond",
  "instrument-serif": "Instrument Serif",
} as const

export type FontKey = keyof typeof FONTS

/** The parts of a shadcn preset a brand uses. */
export interface Preset {
  baseColor: BaseColorName
  theme: ThemeName
  font: FontKey
  fontHeading: FontKey | "inherit"
  radius: RadiusName
  menuAccent: "subtle" | "bold"
}

export const DEFAULT_PRESET: Preset = {
  baseColor: "neutral",
  theme: "neutral",
  font: "inter",
  fontHeading: "inherit",
  radius: "default",
  menuAccent: "subtle",
}

// The order of every list is part of the code format: never reorder, only
// append, following shadcn's own.
const FONT_KEYS = Object.keys(FONTS) as FontKey[]
const RADIUS_KEYS = Object.keys(RADII) as RadiusName[]
const BASE_ORDER = ["neutral", "stone", "zinc", "gray", "mauve", "olive", "mist", "taupe"] as const
const THEME_ORDER = [
  "neutral", "stone", "zinc", "gray", "amber", "blue", "cyan", "emerald", "fuchsia",
  "green", "indigo", "lime", "orange", "pink", "purple", "red", "rose", "sky", "teal",
  "violet", "yellow", "mauve", "olive", "mist", "taupe",
] as const

// Each field's size in bits, lowest first. Fields without a name here don't
// change a brand's colors, type or radius (icons, menus, style, charts).
const FIELDS: readonly [name: keyof Preset | null, bits: number, values: readonly string[]][] = [
  [null, 3, []], // menuColor
  ["menuAccent", 3, ["subtle", "bold"]],
  ["radius", 4, RADIUS_KEYS],
  ["font", 6, FONT_KEYS],
  [null, 6, []], // iconLibrary
  ["theme", 6, THEME_ORDER],
  ["baseColor", 6, BASE_ORDER],
  [null, 6, []], // style
  [null, 6, []], // chartColor, from version b
  ["fontHeading", 5, ["inherit", ...FONT_KEYS]], // from version b
]
const VERSION_A_FIELDS = 8

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

/**
 * Reads a shadcn preset code such as "b0", or the same code inside a
 * `--preset` flag or a ui.shadcn.com link. Null when it isn't one, or when it
 * uses a palette shadcn no longer publishes values for (gray).
 */
export function decodePreset(input: string): Preset | null {
  const text = input.trim()
  const code = text.match(/(?:--preset[ =]|[?&]preset=)([0-9A-Za-z]+)/)?.[1] ?? text
  if (!/^[ab][0-9A-Za-z]{1,9}$/.test(code)) return null

  let bits = 0
  for (const digit of code.slice(1)) bits = bits * 62 + BASE62.indexOf(digit)
  if (!Number.isSafeInteger(bits)) return null

  const result: Record<string, string> = { ...DEFAULT_PRESET }
  let offset = 0
  for (const [name, size, values] of code[0] === "a" ? FIELDS.slice(0, VERSION_A_FIELDS) : FIELDS) {
    // Plain arithmetic: JavaScript's bitwise operators stop at 32 bits.
    const index = Math.floor(bits / 2 ** offset) % 2 ** size
    if (name) result[name] = values[index] ?? values[0]!
    offset += size
  }

  const preset = result as unknown as Preset
  const known = preset.baseColor in BASE_COLORS && (preset.theme in BASE_COLORS || preset.theme in COLOR_THEMES)
  return known ? preset : null
}

export interface PresetTokens {
  colors: Record<string, string>
  headingFont: string
  bodyFont: string
  radius: string
}

/** A preset as DESIGN.md tokens, combined the way shadcn combines them. */
export function presetTokens(preset: Preset): PresetTokens {
  const base: BaseColor = BASE_COLORS[preset.baseColor]
  let { primary, primaryForeground, secondary } = base
  if (preset.theme in COLOR_THEMES) {
    ;[primary, primaryForeground] = COLOR_THEMES[preset.theme as ColorThemeName]
    secondary = COLOR_THEME_SECONDARY
  } else {
    ;({ primary, primaryForeground, secondary } = BASE_COLORS[preset.theme as BaseColorName])
  }
  const bold = preset.menuAccent === "bold"
  const bodyFont = FONTS[preset.font]
  return {
    colors: {
      primary,
      "on-primary": primaryForeground,
      secondary,
      neutral: base.background,
      "on-surface": base.foreground,
      ...(bold
        ? { tertiary: primary, "on-tertiary": primaryForeground }
        : { tertiary: base.accent, "on-tertiary": base.foreground }),
    },
    headingFont: preset.fontHeading === "inherit" ? bodyFont : FONTS[preset.fontHeading],
    bodyFont,
    radius: RADII[preset.radius],
  }
}
