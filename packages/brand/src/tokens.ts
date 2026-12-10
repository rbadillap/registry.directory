// The shadcn color variables a brand sets, in the order people read them.
export const THEME_TOKENS = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "border",
  "input",
  "ring",
] as const

export type ThemeToken = (typeof THEME_TOKENS)[number]

/** Every shadcn color variable with its value, as CSS `oklch()` strings. */
export type ThemeColors = Record<ThemeToken, string>

export function isThemeToken(value: string): value is ThemeToken {
  return (THEME_TOKENS as readonly string[]).includes(value)
}
