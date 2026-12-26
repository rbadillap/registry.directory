import type { CSSProperties, ReactNode } from "react"
import { cn } from "@workspace/ui/lib/utils"

// What each collection holds, drawn as the thing itself: columns for a kanban
// board, rows for a table. One part of each drawing moves the way it moves in
// the real component, one place per step. Decoration to a screen reader: the
// collection's name is always beside it.

const MOVE = "motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-[cubic-bezier(0.77,0,0.175,1)]"

const at = (x: number, y: number): CSSProperties => ({ transform: `translate(${x}px, ${y}px)` })

/** The place a part is in after so many steps: 0, 1, 2, 0, 1… */
const place = (step: number, places: number) => step % places

function Kanban({ step }: { step: number }) {
  return (
    <>
      {[2, 23, 44].map((x) => (
        <g key={x}>
          <rect x={x} y="2" width="18" height="40" className="fill-foreground/6" />
          <rect x={x + 3} y="6" width="12" height="8" className="fill-foreground/20" />
        </g>
      ))}
      <rect x="5" y="17" width="12" height="8" className={cn("fill-foreground", MOVE)} style={at(place(step, 3) * 21, 0)} />
    </>
  )
}

function DataTable({ step }: { step: number }) {
  return (
    <>
      <rect x="2" y="2" width="60" height="7" className="fill-foreground/20" />
      <rect x="2" y="10" width="60" height="8" className={cn("fill-foreground/25", MOVE)} style={at(0, place(step, 4) * 8)} />
      {[14, 22, 30, 38].map((y) => (
        <g key={y} className="fill-foreground/60">
          <rect x="5" y={y - 1} width="14" height="2" />
          <rect x="27" y={y - 1} width="10" height="2" />
          <rect x="47" y={y - 1} width="12" height="2" />
        </g>
      ))}
    </>
  )
}

const BARS = [
  [0.45, 0.7, 0.55, 0.9, 0.65],
  [0.7, 0.5, 0.85, 0.6, 1],
  [0.55, 0.9, 0.65, 1, 0.75],
]

function Dashboard({ step }: { step: number }) {
  const heights = BARS[place(step, BARS.length)] ?? []
  return (
    <>
      {[2, 23, 44].map((x) => (
        <rect key={x} x={x} y="2" width="18" height="10" className="fill-foreground/15" />
      ))}
      <rect x="2" y="15" width="60" height="27" className="fill-foreground/6" />
      {heights.map((height, index) => (
        <rect
          key={index}
          x={8 + index * 10.5}
          y="18"
          width="6"
          height="21"
          className={cn("fill-foreground/70 origin-bottom [transform-box:fill-box]", MOVE)}
          style={{ transform: `scaleY(${height})` }}
        />
      ))}
    </>
  )
}

function Timeline({ step }: { step: number }) {
  return (
    <>
      <rect x="6" y="21" width="52" height="2" className="fill-foreground/20" />
      {[6, 22, 38, 54].map((x, index) => (
        <g key={x}>
          <circle cx={x + 2} cy="22" r="3" className="fill-background stroke-foreground/50" strokeWidth="1.5" />
          <rect x={x - 3} y={index % 2 ? 31 : 9} width="10" height="2" className="fill-foreground/50" />
          <rect x={x - 3} y={index % 2 ? 35 : 5} width="7" height="2" className="fill-foreground/20" />
        </g>
      ))}
      <circle cx="8" cy="22" r="4" className={cn("fill-foreground", MOVE)} style={at(place(step, 4) * 16, 0)} />
    </>
  )
}

function Sidebar({ step }: { step: number }) {
  return (
    <>
      <rect x="2" y="2" width="22" height="40" className="fill-foreground/10" />
      <rect x="26" y="2" width="36" height="40" className="fill-foreground/6" />
      <rect x="4" y="6" width="18" height="7" className={cn("fill-foreground/25", MOVE)} style={at(0, place(step, 4) * 8)} />
      {[9.5, 17.5, 25.5, 33.5].map((y, index) => (
        <rect key={y} x="7" y={y - 1} width={index % 2 ? 9 : 12} height="2" className="fill-foreground/70" />
      ))}
      <rect x="31" y="8" width="18" height="3" className="fill-foreground/25" />
      <rect x="31" y="15" width="26" height="2" className="fill-foreground/15" />
      <rect x="31" y="20" width="22" height="2" className="fill-foreground/15" />
    </>
  )
}

const DRAWINGS: Record<string, (props: { step: number }) => ReactNode> = {
  dashboards: Dashboard,
  "kanban-boards": Kanban,
  "data-tables": DataTable,
  timelines: Timeline,
  sidebars: Sidebar,
}

export function CollectionDrawing({
  slug,
  step = 0,
  className,
}: {
  slug: string
  step?: number
  className?: string
}) {
  const Drawing = DRAWINGS[slug]
  if (!Drawing) return null
  return (
    <svg viewBox="0 0 64 44" className={cn("shrink-0", className)} aria-hidden="true" focusable="false">
      <Drawing step={step} />
    </svg>
  )
}
