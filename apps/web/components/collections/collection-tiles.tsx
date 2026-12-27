"use client"

import { useCallback, useState } from "react"
import Link from "next/link"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar"
import { cn } from "@workspace/ui/lib/utils"
import { CollectionCaptures } from "@/components/collections/collection-captures"
import { CollectionDrawing } from "@/components/collections/collection-drawing"
import { slotOf, stepOf } from "@/lib/collection-turns"
import type { ComponentCollectionSummary } from "@/lib/component-collections-data"

const ROW_PX = 28

// The first registries of the collection, a few at a time. Each step takes the
// top one out and brings the next one in. Every row stays mounted and only
// its place changes, so nothing reloads and the list never has to jump back.
function Inside({
  inside,
  visible,
  step,
}: {
  inside: ComponentCollectionSummary["inside"]
  visible: number
  step: number
}) {
  // One row waits above the window and one below it.
  const moves = inside.length >= visible + 2
  const rows = moves ? inside : inside.slice(0, visible)

  return (
    <div
      aria-hidden="true"
      className="relative overflow-hidden"
      style={{ height: ROW_PX * Math.min(visible, rows.length) }}
    >
      {rows.map((row, index) => {
        const slot = moves ? slotOf(index, step, rows.length) : index
        const leaving = moves && slot === rows.length - 1
        const shown = slot < visible
        return (
          <div
            key={row.registry}
            className={cn(
              "absolute inset-x-0 top-0 flex items-center gap-2",
              (shown || leaving) &&
                "motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-[cubic-bezier(0.77,0,0.175,1)]"
            )}
            style={{
              height: ROW_PX,
              transform: `translateY(${(leaving ? -1 : slot) * ROW_PX}px)`,
            }}
          >
            <Avatar className="size-4 shrink-0">
              {row.avatar && <AvatarImage src={row.avatar} alt="" />}
              <AvatarFallback className="bg-secondary text-muted-foreground text-[10px]">
                {row.registry.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="max-w-[45%] shrink-0 truncate type-meta text-foreground">
              {row.registry}
            </span>
            <span className="min-w-0 truncate type-meta text-muted-foreground">{row.title}</span>
          </div>
        )
      })}
    </div>
  )
}

// The way into each component collection, on the home and on /collections.
// The first tile takes the row, as the first card of every collection does.
// The whole tile is the link: what moves inside it is never a target.
//
// On the home, the first tile can show pictures instead of a drawing. Each one
// links to its author, and a link can't hold another, so in that tile the
// title's link is stretched over the rest and the names sit above it.
export function CollectionTiles({
  collections,
  turns = 0,
  onOpen,
  headingLevel: Heading = "h3",
  withCaptures = false,
}: {
  collections: ComponentCollectionSummary[]
  /** Turns taken so far. Left out, the tiles stay still. */
  turns?: number
  onOpen?: (collection: string, position: number) => void
  headingLevel?: "h2" | "h3"
  /** Show the pictures of the first collection, if it has them. */
  withCaptures?: boolean
}) {
  const [broken, setBroken] = useState(false)
  const onBroken = useCallback(() => setBroken(true), [])
  const captures = withCaptures && !broken ? (collections[0]?.captures ?? null) : null
  // Pictures stand still, so the turns are for the tiles that move.
  const still = captures ? 1 : 0

  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {collections.map((collection, index) => {
        const lead = index === 0
        if (lead && captures) {
          return (
            <li
              key={collection.slug}
              className="relative flex min-w-0 flex-col gap-5 border border-border-subtle bg-background p-4 transition-colors hover:border-border sm:col-span-2 md:p-6"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <Heading className="text-lg font-semibold tracking-tight md:text-xl">
                    <Link
                      href={`/collections/${collection.slug}`}
                      prefetch={false}
                      onClick={() => onOpen?.(collection.slug, index + 1)}
                      className="underline-offset-4 after:absolute after:inset-0 hover:underline focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ring"
                    >
                      {collection.title}
                    </Link>
                  </Heading>
                  <p className="text-sm text-muted-foreground text-pretty">
                    {collection.standfirst}
                  </p>
                </div>
                <span className="shrink-0 pt-1.5 type-meta text-muted-foreground tabular-nums">
                  {collection.registries} registries
                </span>
              </div>
              <CollectionCaptures captures={captures} onBroken={onBroken} />
            </li>
          )
        }
        const step = stepOf(index - still, turns, collections.length - still)
        return (
          <li key={collection.slug} className={cn("min-w-0", lead && "sm:col-span-2")}>
            {/* No prefetch: the home would ask for every collection each time
                someone scrolls past, to open one of them at most. */}
            <Link
              href={`/collections/${collection.slug}`}
              prefetch={false}
              onClick={() => onOpen?.(collection.slug, index + 1)}
              className={cn(
                "group flex h-full flex-col justify-between gap-4 border border-border-subtle bg-background p-4 transition-colors hover:border-border focus-visible:outline-2 focus-visible:outline-ring",
                lead && "md:p-6"
              )}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <Heading
                    className={cn(
                      "font-semibold tracking-tight group-hover:underline underline-offset-4",
                      lead ? "text-lg md:text-xl" : "text-sm"
                    )}
                  >
                    {collection.title}
                  </Heading>
                  <p
                    className={cn("text-muted-foreground text-pretty", lead ? "text-sm" : "text-xs")}
                  >
                    {collection.standfirst}
                  </p>
                </div>
                <CollectionDrawing
                  slug={collection.slug}
                  step={step}
                  className={lead ? "w-20 md:w-28" : "w-16"}
                />
              </div>
              <div className="flex flex-col gap-1 border-t border-border-subtle pt-3">
                <span className="type-meta text-muted-foreground tabular-nums">
                  {collection.registries} registries
                </span>
                <Inside inside={collection.inside} visible={lead ? 3 : 2} step={step} />
              </div>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
