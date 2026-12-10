// Our own sample brand. It's a good DESIGN.md with one thing left to improve
// on purpose (white text on copper), so a first try shows what a check finds.

export const SAMPLE_FILE_NAME = "harbor.DESIGN.md"

export const SAMPLE_DESIGN_MD = `---
version: alpha
name: Harbor
description: Calm, nautical, built for long reading sessions.
colors:
  primary: "#0B4F6C"
  on-primary: "#FFFFFF"
  secondary: "#DCE8EC"
  on-secondary: "#0B4F6C"
  tertiary: "#E8834A"
  neutral: "#F6F4EF"
  on-surface: "#1B2328"
typography:
  h1:
    fontFamily: Bricolage Grotesque
    fontSize: 2.5rem
    fontWeight: 600
  body-md:
    fontFamily: DM Sans
    fontSize: 1rem
rounded:
  sm: 6px
  md: 10px
spacing:
  sm: 8px
  md: 16px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
  badge-accent:
    backgroundColor: "{colors.tertiary}"
    textColor: "#FFFFFF"
---

## Overview

Harbor feels like a well-kept logbook: quiet blues, warm paper, one copper accent.

## Colors

- **Primary (#0B4F6C):** Deep harbor blue for actions and headings.
- **Tertiary (#E8834A):** Copper, used sparingly for highlights.
- **Neutral (#F6F4EF):** Warm paper background.
`

/** Whether a file is our sample, unchanged. Only Windows line endings are ignored. */
export function isSample(text: string): boolean {
  return text.replace(/\r\n/g, "\n") === SAMPLE_DESIGN_MD
}
