"use client"

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { cn } from "@workspace/ui/lib/utils"

export interface AccessTab {
  id: string
  label: string
  count: number
  content: ReactNode
}

// A registry's items, separated by who can install them. Every panel is in
// the page and only the chosen one shows, so the links in the others stay
// there for crawlers and for find-in-page tools that read the markup.
//
// The first tab opens by default. A link ending in #{id} opens that one: the
// search uses it to land on the part of the registry it was showing.
export function AccessTabs({ tabs, className }: { tabs: AccessTab[]; className?: string }) {
  const [active, setActive] = useState(tabs[0]?.id)
  const triggers = useRef(new Map<string, HTMLButtonElement>())
  const prefix = useId()

  useEffect(() => {
    const wanted = window.location.hash.slice(1)
    if (tabs.some((tab) => tab.id === wanted)) setActive(wanted)
    // Read once, for the address the page was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleKeyDown = (event: KeyboardEvent, index: number) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = tabs[(index + step + tabs.length) % tabs.length]!
    setActive(next.id)
    triggers.current.get(next.id)?.focus()
  }

  return (
    <section className={cn("min-w-0 space-y-5", className)}>
      {/* The names of registries can be long: the row scrolls sideways on a
          phone instead of breaking in two. */}
      <div
        role="tablist"
        aria-label="Items by access"
        className="-mx-4 flex gap-6 overflow-x-auto border-b border-border px-4 md:mx-0 md:px-0"
      >
        {tabs.map((tab, index) => {
          const selected = tab.id === active
          return (
            <button
              key={tab.id}
              ref={(node) => {
                if (node) triggers.current.set(tab.id, node)
                else triggers.current.delete(tab.id)
              }}
              type="button"
              role="tab"
              id={`${prefix}-${tab.id}-tab`}
              aria-selected={selected}
              aria-controls={`${prefix}-${tab.id}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(tab.id)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn(
                "flex shrink-0 items-baseline gap-2 whitespace-nowrap border-b-2 pb-2.5 text-[15px] font-semibold transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                selected
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
              <span className="font-mono text-xs font-normal tabular-nums text-muted-foreground">
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${prefix}-${tab.id}-panel`}
          aria-labelledby={`${prefix}-${tab.id}-tab`}
          hidden={tab.id !== active}
          className="space-y-8"
        >
          {tab.content}
        </div>
      ))}
    </section>
  )
}
