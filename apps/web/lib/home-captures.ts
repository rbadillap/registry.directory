// The pictures in the home's first collection. Someone chose these three, one
// by one: a run of the indexer never adds, swaps or reorders them. How they
// are chosen, taken and kept is in skills/home-captures/SKILL.md.

import { demoHref } from "./demo-link.ts"
import { availabilityGroup, itemAvailability } from "./item-availability.ts"
import type { CollectionSource } from "./component-collections.ts"

export interface HomeCapture {
  /** The registry's name in directory.json. */
  registry: string
  /** The item the picture shows. Not always the one on the collection's card. */
  item: string
  /**
   * A file of ours under public/, or the author's own picture on their site
   * when they publish one for others to link.
   */
  light: string
  /** Left out when the author publishes a single picture: it serves for both. */
  dark?: string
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
    // Their terms let a directory show the screenshots they publish, premium
    // ones included, beside a link to the block, and not keep copies:
    // https://www.shadcnblocks.com/terms. They publish it in light only.
    registry: "Shadcn Blocks",
    item: "dashboard14",
    light: "https://cdn.shadcnblocks.com/shadcnblocks/screenshots/block/dashboard14-4x3.webp",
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

/** What is read of a registry to show one of its items. */
export type CaptureSource = Pick<
  CollectionSource,
  "entry" | "avatarUrl" | "items" | "demos" | "affiliate"
>

/**
 * The pictures to show, or null to keep the drawing. Three or none: a row with
 * a hole in it looks broken. A picture goes when its registry leaves the
 * directory, when its item or the item's preview does, or when its file isn't
 * there.
 */
export function shownCaptures(
  chosen: readonly HomeCapture[],
  sources: readonly CaptureSource[],
  hasFile: (path: string) => boolean
): ShownCapture[] | null {
  const shown = chosen.flatMap(({ registry, item: name, light, dark = light }): ShownCapture[] => {
    const source = sources.find(({ entry }) => entry.name === registry)
    const item = source?.items.find((candidate) => candidate.name === name)
    const demo = source?.demos[name]
    if (!source || !item || !demo || item.resolution === "gone") return []
    if (![light, dark].filter((path) => path.startsWith("/")).every(hasFile)) return []
    return [
      {
        registry,
        avatar: source.avatarUrl,
        light,
        dark,
        href: demoHref(demo, "home_preview", source.affiliate),
        sponsored: Boolean(source.affiliate),
        premium: availabilityGroup(itemAvailability(item)) === "closed",
      },
    ]
  })
  return shown.length === CAPTURES_SHOWN ? shown : null
}
