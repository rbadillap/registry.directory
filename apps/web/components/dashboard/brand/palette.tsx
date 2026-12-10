import type { ThemeColors, ThemeToken } from "@workspace/brand/theme"
import { cn } from "@workspace/ui/lib/utils"

const BANDS: readonly [token: ThemeToken, grow: number][] = [
  ["primary", 5],
  ["accent", 2],
  ["secondary", 2],
  ["background", 3],
  ["foreground", 1],
]

/** The brand at a glance: its colors, in about the proportions they're used. */
export function Palette({ colors, className }: { colors: ThemeColors; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("flex w-full", className)}>
      {BANDS.map(([token, grow]) => (
        <span key={token} style={{ background: colors[token], flexGrow: grow }} />
      ))}
    </span>
  )
}
