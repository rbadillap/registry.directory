import type { ItemAvailability } from "./item-availability"
import type { IndexedItem } from "./items-index"

// The shape of /items.json.
//
// Every item names its registry, and there are tens of thousands of items
// across a few hundred registries. Writing the registry out in full on every
// item made the file mostly repetition, so each registry is listed once and
// an item carries its position in that list.
//
// Availability is written the same way round: not on each item, but as the
// ranges of positions it covers. Items of one registry sit together and tend
// to share it, so a few kilobytes say it for all of them. A position in no
// range is an item anyone can install.
//
// Most items have no categories, and an item without any leaves the field out
// instead of carrying an empty list.
export type ItemRegistry = IndexedItem["registry"]

export type ItemsFile = {
  registries: ItemRegistry[]
  /** For each availability, the [first, last] positions in `items` it covers. */
  availability: Partial<Record<ItemAvailability, Array<[number, number]>>>
  items: Array<
    Omit<IndexedItem, "registry" | "availability" | "categories"> & {
      registry: number
      categories?: string[]
    }
  >
}

// Vercel refuses a prerendered file over 20 MB. The build stops a little
// before that, so a growing catalog fails on its pull request instead of in
// the production build.
export const ITEMS_FILE_LIMIT_BYTES = 19 * 1024 * 1024

export function encodeItemsFile(items: IndexedItem[]): ItemsFile {
  const registries: ItemRegistry[] = []
  const positions = new Map<string, number>()
  const ranges: ItemsFile["availability"] = {}

  return {
    registries,
    availability: ranges,
    items: items.map(({ registry, availability, categories, ...item }, index) => {
      if (availability) {
        const covered = (ranges[availability] ??= [])
        const last = covered.at(-1)
        if (last && last[1] === index - 1) last[1] = index
        else covered.push([index, index])
      }
      let position = positions.get(registry.basePath)
      if (position === undefined) {
        position = registries.length
        registries.push(registry)
        positions.set(registry.basePath, position)
      }
      return { ...item, ...(categories.length > 0 ? { categories } : {}), registry: position }
    }),
  }
}

// Returns no items rather than throwing when the file is malformed or names a
// registry it doesn't list, so the search shows nothing instead of breaking.
export function decodeItemsFile(data: unknown): IndexedItem[] {
  if (!data || typeof data !== "object") return []
  const { registries, availability: ranges = {}, items } = data as Partial<ItemsFile>
  if (!Array.isArray(registries) || !Array.isArray(items)) return []

  const availabilities: Array<ItemAvailability | undefined> = []
  for (const [availability, covered] of Object.entries(ranges)) {
    for (const [first, last] of covered) {
      for (let index = first; index <= last && index < items.length; index++) {
        availabilities[index] = availability as ItemAvailability
      }
    }
  }

  const decoded: IndexedItem[] = []
  items.forEach((item, index) => {
    const registry = registries[item.registry]
    const availability = availabilities[index]
    if (registry) {
      decoded.push({
        ...item,
        categories: item.categories ?? [],
        ...(availability ? { availability } : {}),
        registry,
      })
    }
  })
  return decoded
}
