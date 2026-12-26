/**
 * Cross-registry item index types.
 * Data is generated at build time by registry-items.ts.
 */

import type { ItemAvailability } from "./item-availability"

export interface IndexedItem {
  name: string
  type: string
  // The human name the author gave the item, when there is one: "Voice Orb"
  // for voice-orb. Searched and shown; absent rather than empty.
  title?: string
  description: string
  // The page on the author's own site where the item can be seen working.
  // Absent when the author's sitemap names none.
  demo?: string
  // Why not just anyone can install it: it asks for a license or an account,
  // it is gone, or nobody has checked. Absent when the origin serves it.
  availability?: ItemAvailability
  categories: string[]
  registry: {
    name: string
    // Route prefix on registry.directory: "/{owner}/{repo}" or "/{handle}"
    basePath: string
    avatarUrl: string | null
  }
}
