import { existsSync } from "node:fs"
import { join } from "node:path"
import {
  COMPONENT_COLLECTIONS,
  buildComponentCollection,
  type CollectionSource,
  type ComponentCollection,
} from "./component-collections"
import { getAffiliates } from "./affiliates"
import { loadDemosFor } from "./demos"
import { hasOnlyRenderableFiles } from "./file-utils"
import { fetchAllGitHubStats } from "./github-stats"
import {
  HOME_CAPTURES,
  HOME_CAPTURES_COLLECTION,
  shownCaptures,
  type ShownCapture,
} from "./home-captures"
import { loadRegistryView } from "./registry-data"
import { loadDirectory, parseGithubRef, registryBasePath } from "./resolve-registry"

// The component collections, computed from the committed views while the site
// builds. Nothing stores the result: a stored copy is one more thing that can
// disagree with the views it came from, and a `pnpm index` that only touched
// one registry would leave it behind.

/** What the home and the collections page show of a collection. */
export interface ComponentCollectionSummary {
  slug: string
  title: string
  standfirst: string
  registries: number
  /** What is on top of the page, for its tile to show. */
  inside: { registry: string; avatar: string | null; title: string }[]
  /** Three pictures chosen by hand, on the one collection that has them. */
  captures: ShownCapture[] | null
}

const hasPublicFile = (path: string) => existsSync(join(process.cwd(), "public", path))

const SHOWN_INSIDE = 6

async function loadSources(): Promise<CollectionSource[]> {
  const directory = await loadDirectory()
  const [affiliates, githubStats] = await Promise.all([
    getAffiliates(),
    fetchAllGitHubStats(directory),
  ])

  const sources = await Promise.all(
    directory.map(async (entry): Promise<CollectionSource | null> => {
      const basePath = registryBasePath(entry)
      if (!basePath) return null
      const [view, demos] = await Promise.all([loadRegistryView(entry), loadDemosFor(entry)])
      if (!view) return null

      const gh = parseGithubRef(entry.github_url)
      return {
        entry,
        basePath,
        avatarUrl: gh ? `https://github.com/${gh.owner}.png` : (entry.github_profile ?? null),
        // An item made only of binaries has no page to open.
        items: view.items.filter((item) => hasOnlyRenderableFiles(item.files)),
        demos,
        stars: entry.github_url ? githubStats[entry.github_url]?.stars : undefined,
        affiliate: affiliates[entry.url],
      }
    })
  )
  return sources.filter((source): source is CollectionSource => source !== null)
}

let sourcesPromise: Promise<CollectionSource[]> | null = null

function sourcesOnce(): Promise<CollectionSource[]> {
  sourcesPromise ??= loadSources()
  return sourcesPromise
}

let collectionsPromise: Promise<ComponentCollection[]> | null = null

/** Every collection with enough registries in it, in the order they are shown. */
export function loadComponentCollections(): Promise<ComponentCollection[]> {
  // Once per process: the home, the sitemap and each collection's page all ask.
  collectionsPromise ??= sourcesOnce().then((sources) =>
    COMPONENT_COLLECTIONS.flatMap(
      (definition) => buildComponentCollection(definition, sources) ?? []
    )
  )
  return collectionsPromise
}

export async function loadComponentCollectionSummaries(): Promise<ComponentCollectionSummary[]> {
  const [collections, sources] = await Promise.all([loadComponentCollections(), sourcesOnce()])
  return collections.map(({ slug, title, standfirst, cards }) => ({
    slug,
    title,
    standfirst,
    registries: cards.length,
    inside: cards
      .slice(0, SHOWN_INSIDE)
      .map(({ registry, avatar, title }) => ({ registry, avatar, title })),
    captures:
      slug === HOME_CAPTURES_COLLECTION
        ? shownCaptures(HOME_CAPTURES, sources, hasPublicFile)
        : null,
  }))
}
