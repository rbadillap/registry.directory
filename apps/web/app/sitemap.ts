import { MetadataRoute } from 'next'
import { ourFailure } from "@/lib/failures"
import { hasOnlyRenderableFiles } from "@/lib/file-utils"
import { loadDirectory, registryBasePath } from "@/lib/resolve-registry"
import { loadRegistryView } from "@/lib/registry-data"
import { withheldFromCatalog } from "@/lib/catalog"
import { fetchAllGitHubStats } from "@/lib/github-stats"
import { loadComponentCollections } from "@/lib/component-collections-data"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://registry.directory'
  const entries: MetadataRoute.Sitemap = []

  // One timestamp for the whole build. Stamping `new Date()` per entry would
  // tell crawlers every URL in the directory changed on every deploy, which is
  // how a sitemap teaches Google to stop trusting its own lastmod. The home
  // page genuinely does change with each deploy — the item pages below only
  // claim a date when their registry gives us one.
  const builtAt = new Date()

  // Homepage
  entries.push({
    url: baseUrl,
    lastModified: builtAt,
    changeFrequency: 'weekly',
    priority: 1,
  })

  try {
    // Like the home, these are rebuilt from the whole catalogue each time.
    const collections = await loadComponentCollections()
    for (const path of ["", ...collections.map(({ slug }) => `/${slug}`)]) {
      entries.push({
        url: `${baseUrl}/collections${path}`,
        lastModified: builtAt,
        changeFrequency: 'weekly',
        priority: 0.8,
      })
    }

    const registries = await loadDirectory()

    // Real lastmod for registry landings: the upstream repo's last push, read
    // from the same cached github.json the home page already builds against.
    // Empty when GITHUB_TOKEN is absent, which just means we omit the hint.
    const githubStats = await fetchAllGitHubStats(registries)

    const perRegistry = await Promise.allSettled(
      registries.map(async (registry): Promise<MetadataRoute.Sitemap> => {
        // Canonical prefix: /{owner}/{repo} for github-backed entries,
        // /{handle} for namespaced ones. Redirect-only handle aliases are
        // intentionally not listed — redirects don't belong in sitemaps.
        const basePath = registryBasePath(registry)
        if (!basePath) return []

        const lastCommit = registry.github_url
          ? githubStats[registry.github_url]?.lastCommit
          : undefined

        // Registry overview page
        const urls: MetadataRoute.Sitemap = [
          {
            url: `${baseUrl}${basePath}`,
            ...(lastCommit
              ? { lastModified: new Date(lastCommit) }
              : {}),
            changeFrequency: 'weekly',
            priority: 0.8,
          },
        ]

        const view = await loadRegistryView(registry)
        if (!view) return urls

        // Only items someone can install: the set /r serves, by the rule /r
        // uses. Everything else keeps its page, but the sitemap does not
        // send crawlers to render thousands of them.
        if (!view.resolvable) return urls

        const seen = new Set<string>()
        for (const item of view.items) {
          if (seen.has(item.name)) continue
          seen.add(item.name)
          if (withheldFromCatalog(item)) continue
          if (!hasOnlyRenderableFiles(item.files)) {
            continue
          }

          // No per-item date exists upstream, so we inherit the repo's push
          // date rather than invent one. Absent is better than wrong: a false
          // lastmod is the fastest way to get the whole file discounted.
          urls.push({
            url: `${baseUrl}${basePath}/${item.name}`,
            ...(lastCommit ? { lastModified: new Date(lastCommit) } : {}),
            changeFrequency: 'monthly',
            priority: 0.6,
          })
        }

        return urls
      })
    )

    for (const result of perRegistry) {
      if (result.status === 'fulfilled') {
        entries.push(...result.value)
      }
    }
  } catch (error) {
    ourFailure('sitemap: could not build it', error)
  }

  return entries
}
