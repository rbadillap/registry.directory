import { availabilityGroup, summarizeAccess, type AvailabilitySummary } from "./item-availability.ts"
import type { IndexedItem } from "./items-index"

// A search's component results, separated by what someone can do with them.
//
// Ranking stays the search's: inside each section the results keep the order
// they were found in, and carry the position they were found at.

export interface RankedItem {
  item: IndexedItem
  /** Where the search ranked it among all its results, from 0. */
  position: number
}

/** One registry's share of the results that need its access. */
export interface ClosedRegistry {
  registry: IndexedItem["registry"]
  items: RankedItem[]
  /** What it asks for, when every one of these items declares the same. */
  ask: AvailabilitySummary["ask"]
}

export interface SearchSections {
  open: RankedItem[]
  /** Registries with the most results first; ties keep the search's order. */
  closed: ClosedRegistry[]
  closedCount: number
  unconfirmed: RankedItem[]
}

export function sectionResults(items: readonly IndexedItem[]): SearchSections {
  const open: RankedItem[] = []
  const unconfirmed: RankedItem[] = []
  const closed = new Map<string, RankedItem[]>()
  let closedCount = 0

  items.forEach((item, position) => {
    const ranked = { item, position }
    const group = availabilityGroup(item.availability)
    if (group === "open") open.push(ranked)
    else if (group === "unconfirmed") unconfirmed.push(ranked)
    else {
      closedCount += 1
      const listed = closed.get(item.registry.basePath)
      if (listed) listed.push(ranked)
      else closed.set(item.registry.basePath, [ranked])
    }
  })

  return {
    open,
    unconfirmed,
    closedCount,
    // By how much each one has for this search and nothing else: whether a
    // registry is a partner does not move it.
    closed: Array.from(closed.values())
      .map((ranked) => ({
        registry: ranked[0]!.item.registry,
        items: ranked,
        ask: summarizeAccess(ranked.map(({ item }) => item.availability)),
      }))
      .sort((a, b) => b.items.length - a.items.length),
  }
}
