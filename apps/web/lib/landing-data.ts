import type { DirectoryEntry, AffiliateConfig } from "./types"
import type { RegistryItem } from "./registry-types"
import {
  loadKnownNamespaces,
  loadRegistryView,
  type RegistryViewItem,
} from "./registry-data"
import { createInstallSetup, type InstallSetup } from "./install-setup"
import { itemAvailability, summarizeAvailability, type AvailabilitySummary } from "./item-availability"
import { groupItemsByCategory } from "./registry-mappings"
import { hasOnlyRenderableFiles } from "./file-utils"
import { fetchGitHubStatsForUrl } from "./github-stats"
import { getAffiliates } from "./affiliates"
import { loadDemosFor } from "./demos"
import { loadRegistryIndex } from "./resolve-registry"

export type SemanticCategory = { name: string; count: number }

export function extractSemanticCategories(
  items: RegistryItem[]
): SemanticCategory[] {
  const counts = new Map<string, number>()
  for (const item of items) {
    if (item.categories) {
      for (const cat of item.categories) {
        counts.set(cat, (counts.get(cat) || 0) + 1)
      }
    }
  }
  return Array.from(counts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
}

// Resolve the curated featured names against the fetched index. Declared
// names that don't resolve (or aren't renderable) are dropped with a build
// warning — the next index run re-verifies, so drift surfaces there.
export function resolveFeaturedItems(
  registry: DirectoryEntry,
  items: RegistryViewItem[]
): RegistryViewItem[] {
  if (!registry.featured?.length) return []

  const byName = new Map(items.map((item) => [item.name, item]))
  const resolved = registry.featured
    .map((name) => byName.get(name))
    .filter((item): item is RegistryViewItem => Boolean(item))
    .filter((item) => hasOnlyRenderableFiles(item.files))
    .slice(0, 6)

  if (resolved.length < registry.featured.length) {
    const missing = registry.featured.filter(
      (name) => !resolved.some((item) => item.name === name)
    )
    console.warn(
      `[Landing] ${registry.name}: featured items not resolved:`,
      missing
    )
  }

  return resolved
}

export interface LandingData {
  categories: Map<string, RegistryViewItem[]> | null
  featuredItems: RegistryViewItem[]
  totalItems: number
  availability: AvailabilitySummary
  githubStats: { stars: number; lastCommit: string } | null
  semanticCategories: SemanticCategory[]
  affiliate: AffiliateConfig | null
  /** Items' own pages on the registry's site, by item name. */
  demos: Record<string, string>
  /** What a project runs once before installing, for the open items that need it. */
  installSetups: Record<string, InstallSetup>
}

// Only open items: a closed one takes its registry's own instructions, which
// come with the access.
async function loadInstallSetups(
  registry: DirectoryEntry
): Promise<Record<string, InstallSetup>> {
  const [view, known] = await Promise.all([
    loadRegistryView(registry),
    loadKnownNamespaces(),
  ])
  if (!view) return {}
  const setupFor = createInstallSetup(view, registry, known)
  return Object.fromEntries(
    view.items
      .filter((item) => !itemAvailability(item))
      .map((item) => [item.name, setupFor(item)] as const)
      .filter(([, setup]) => setup.length > 0)
  )
}

// Everything the RegistryLanding needs, for any entry — github-backed or
// handle-only. `categories: null` = degraded mode (no usable aggregate index).
export async function loadLandingData(
  registry: DirectoryEntry
): Promise<LandingData> {
  const registryData = await loadRegistryIndex(registry)

  const items = Array.isArray(registryData?.items) ? registryData.items : []
  const categoriesMap = items.length > 0 ? groupItemsByCategory(items) : null
  const degraded = !categoriesMap || categoriesMap.size === 0

  if (degraded) {
    console.warn(`[Landing] ${registry.name}: degraded mode (no usable index)`)
  }

  const totalItems = categoriesMap
    ? Array.from(categoriesMap.values()).reduce(
        (sum, typed) => sum + typed.length,
        0
      )
    : 0

  const [githubStats, affiliates, demos, installSetups] = await Promise.all([
    registry.github_url
      ? fetchGitHubStatsForUrl(registry.github_url)
      : Promise.resolve(null),
    getAffiliates(),
    loadDemosFor(registry),
    loadInstallSetups(registry),
  ])

  return {
    categories: degraded ? null : categoriesMap,
    featuredItems: resolveFeaturedItems(registry, items),
    totalItems,
    availability: summarizeAvailability(
      categoriesMap ? Array.from(categoriesMap.values()).flat() : []
    ),
    githubStats,
    semanticCategories: extractSemanticCategories(items),
    affiliate: affiliates[registry.url] ?? null,
    demos,
    installSetups,
  }
}
