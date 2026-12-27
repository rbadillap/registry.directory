"use client"

import { useEffect, useRef, useState } from "react"
import { Pause, Play } from "lucide-react"
import { CollectionTiles } from "@/components/collections/collection-tiles"
import { CollectionHeader } from "@/components/home/collections"
import { useAnalytics } from "@/hooks/use-analytics"
import { COLLECTIONS_LINE } from "@/lib/component-collections"
import type { ComponentCollectionSummary } from "@/lib/component-collections-data"

const HEADER = {
  title: "Start from what you need",
  standfirst: COLLECTIONS_LINE,
}

const TURN_MS = 1800
/** On screen this long, the section counts as seen and not scrolled past. */
const SEEN_MS = 1000

// Once per page load: a search and back mounts the section again.
let reported = false

const prefersStill = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/**
 * The home's first section, for someone who arrives knowing what they need and
 * not whose. The tiles take turns to show the next registry inside, one tile
 * at a time. They wait while someone points at them, reaches one with the
 * keyboard, looks at another tab, or has scrolled past, and there is a button
 * to stop them. Under prefers-reduced-motion they never start.
 */
export function ComponentCollections({
  collections,
}: {
  collections: ComponentCollectionSummary[]
}) {
  const { trackHomeCollectionsSeen, trackHomeCollectionOpened } = useAnalytics()
  const tiles = useRef<HTMLDivElement>(null)
  const [turns, setTurns] = useState(0)
  const [stopped, setStopped] = useState(false)
  const [attended, setAttended] = useState(false)
  const [onScreen, setOnScreen] = useState(false)

  useEffect(() => {
    const element = tiles.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry?.isIntersecting ?? false))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (stopped || attended || !onScreen) return
    const id = setInterval(() => {
      if (document.hidden || prefersStill()) return
      setTurns((n) => n + 1)
    }, TURN_MS)
    return () => clearInterval(id)
  }, [stopped, attended, onScreen])

  // Seen means half of the first tile, for a second. The whole section is
  // taller than a phone, so a share of it would never count there.
  useEffect(() => {
    const first = tiles.current?.querySelector("li")
    if (!first || reported) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer)
        if (!entry?.isIntersecting) return
        timer = setTimeout(() => {
          if (reported) return
          reported = true
          observer.disconnect()
          trackHomeCollectionsSeen({ collections: collections.length, moving: !prefersStill() })
        }, SEEN_MS)
      },
      { threshold: 0.5 }
    )
    observer.observe(first)
    return () => {
      clearTimeout(timer)
      observer.disconnect()
    }
  }, [collections.length, trackHomeCollectionsSeen])

  if (collections.length === 0) return null

  const Icon = stopped ? Play : Pause
  return (
    <section aria-label={HEADER.title} className="border-t border-border-subtle py-12">
      <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] gap-8">
        <div className="md:sticky md:top-[calc(var(--sticky-search-h)_+_1.5rem)] self-start">
          <CollectionHeader collection={HEADER} />
          <button
            type="button"
            onClick={() => setStopped((value) => !value)}
            className="mt-3 inline-flex min-h-8 items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring motion-reduce:hidden"
          >
            <Icon className="size-3" aria-hidden="true" />
            {stopped ? "Play" : "Pause"}
            <span className="sr-only"> the movement</span>
          </button>
        </div>
        <div
          ref={tiles}
          className="min-w-0"
          // A finger that taps or scrolls is not one that points.
          onPointerEnter={(event) => event.pointerType === "mouse" && setAttended(true)}
          onPointerLeave={() => setAttended(false)}
          onFocus={(event) => event.target.matches(":focus-visible") && setAttended(true)}
          onBlur={() => setAttended(false)}
        >
          <CollectionTiles
            collections={collections}
            turns={turns}
            withCaptures
            onOpen={(collection, position) => trackHomeCollectionOpened({ collection, position })}
          />
        </div>
      </div>
    </section>
  )
}
