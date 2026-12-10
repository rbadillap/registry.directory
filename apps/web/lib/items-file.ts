import type { IndexedItem } from "./items-index"

// The shape of /items.json.
//
// Every item names its registry, and there are tens of thousands of items
// across a few hundred registries. Writing the registry out in full on every
// item made the file mostly repetition, so each registry is listed once and
// an item carries its position in that list.
export type ItemRegistry = IndexedItem["registry"]

export type ItemsFile = {
  registries: ItemRegistry[]
  items: Array<Omit<IndexedItem, "registry"> & { registry: number }>
}

// Vercel refuses a prerendered file over 20 MB. The build stops a little
// before that, so a growing catalog fails on its pull request instead of in
// the production build.
export const ITEMS_FILE_LIMIT_BYTES = 19 * 1024 * 1024

export function encodeItemsFile(items: IndexedItem[]): ItemsFile {
  const registries: ItemRegistry[] = []
  const positions = new Map<string, number>()

  return {
    registries,
    items: items.map(({ registry, ...item }) => {
      let position = positions.get(registry.basePath)
      if (position === undefined) {
        position = registries.length
        registries.push(registry)
        positions.set(registry.basePath, position)
      }
      return { ...item, registry: position }
    }),
  }
}

// Returns no items rather than throwing when the file is malformed or names a
// registry it doesn't list, so the search shows nothing instead of breaking.
export function decodeItemsFile(data: unknown): IndexedItem[] {
  if (!data || typeof data !== "object") return []
  const { registries, items } = data as Partial<ItemsFile>
  if (!Array.isArray(registries) || !Array.isArray(items)) return []

  const decoded: IndexedItem[] = []
  for (const item of items) {
    const registry = registries[item.registry]
    if (registry) decoded.push({ ...item, registry })
  }
  return decoded
}
