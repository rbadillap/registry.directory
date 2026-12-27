// The pictures in the home's first collection. Someone chose these three, one
// by one: a run of the indexer never adds, swaps or reorders them. How they
// are chosen, taken and kept is in skills/home-captures/SKILL.md.

import { demoHref } from "./demo-link.ts"
import { availabilityGroup } from "./item-availability.ts"
import type { ComponentCollectionCard } from "./component-collections.ts"

export interface HomeCapture {
  /** The registry's name in directory.json. */
  registry: string
  /** The item the picture shows. */
  item: string
  /**
   * A file of ours under public/, or the author's own picture on their site
   * when they publish one for others to link.
   */
  light: string
  dark: string
  /** Ours only: the page it was taken from, and the day. */
  takenFrom?: string
  takenOn?: string
}

/** The row has room for this many, and shows no fewer. */
export const CAPTURES_SHOWN = 3

/** The collection that shows them. The others keep their drawing. */
export const HOME_CAPTURES_COLLECTION = "dashboards"

export const HOME_CAPTURES: readonly HomeCapture[] = [
  {
    registry: "shadcn/ui",
    item: "dashboard-01",
    light: "/captures/shadcn-ui-dashboard-01-light.webp",
    dark: "/captures/shadcn-ui-dashboard-01-dark.webp",
    takenFrom: "https://ui.shadcn.com/view/new-york-v4/dashboard-01",
    takenOn: "2026-12-26",
  },
  {
    // Their docs ask to link these and not to copy them, with a visible link
    // to the block beside each one: https://reui.io/docs/embed
    registry: "ReUI",
    item: "dashboard-1",
    light: "https://reui.io/thumbnails/blocks/dashboard-1-light.webp",
    dark: "https://reui.io/thumbnails/blocks/dashboard-1-dark.webp",
  },
  {
    registry: "8bitcn",
    item: "dashboard-01",
    light: "/captures/8bitcn-dashboard-01-light.webp",
    dark: "/captures/8bitcn-dashboard-01-dark.webp",
    takenFrom: "https://www.8bitcn.com/dashboard",
    takenOn: "2026-12-26",
  },
]

/** One picture, with what its caption says. */
export interface ShownCapture {
  registry: string
  avatar: string | null
  light: string
  dark: string
  /** The item's page on the author's site. */
  href: string
  sponsored: boolean
  premium: boolean
}

/**
 * The pictures to show, or null to keep the drawing. Three or none: a row with
 * a hole in it looks broken. A picture goes when its item leaves the
 * collection, when the item's preview does, or when its file isn't there.
 */
export function shownCaptures(
  chosen: readonly HomeCapture[],
  cards: readonly ComponentCollectionCard[],
  hasFile: (path: string) => boolean
): ShownCapture[] | null {
  const shown = chosen.flatMap((capture): ShownCapture[] => {
    const card = cards.find(
      ({ registry, name }) => registry === capture.registry && name === capture.item
    )
    if (!card?.demo) return []
    const files = [capture.light, capture.dark].filter((path) => path.startsWith("/"))
    if (!files.every(hasFile)) return []
    return [
      {
        registry: card.registry,
        avatar: card.avatar,
        light: capture.light,
        dark: capture.dark,
        href: demoHref(card.demo, "home_preview", card.affiliate),
        sponsored: Boolean(card.affiliate),
        premium: availabilityGroup(card.availability) === "closed",
      },
    ]
  })
  return shown.length === CAPTURES_SHOWN ? shown : null
}
