import { ViewerHeader } from "@/components/viewer/viewer-header"
import { addUtmParams } from "@/lib/utm-utils"
import { getInstallCommand } from "@/lib/install-command"
import { sortByTypeRelevance } from "@/lib/registry-mappings"
import type { RegistryViewItem } from "@/lib/registry-data"
import { itemAvailability, type AvailabilitySummary } from "@/lib/item-availability"
import type { AffiliateConfig, DirectoryEntry } from "@/lib/types"
import type { SemanticCategory } from "@/lib/landing-data"
import { LandingHero } from "./landing-hero"
import { AccessCard } from "./access-card"
import { InstallCard } from "./install-card"
import { ProCard } from "./pro-card"
import { FeaturedGrid } from "./featured-grid"
import { BrowseByType } from "./browse-by-type"
import { TagsSection } from "./tags-section"

interface RegistryLandingProps {
  registry: DirectoryEntry
  // Route prefix this landing lives under: "/{owner}/{repo}" or "/{handle}"
  basePath: string
  // null = degraded mode: the registry exposes no usable aggregate index
  categories: Map<string, RegistryViewItem[]> | null
  featuredItems: RegistryViewItem[]
  totalItems: number
  availability: AvailabilitySummary
  githubStats?: { stars: number; lastCommit: string } | null
  semanticCategories?: SemanticCategory[]
  affiliate?: AffiliateConfig | null
}

export function RegistryLanding({
  registry,
  basePath,
  categories,
  featuredItems,
  totalItems,
  availability,
  githubStats,
  semanticCategories = [],
  affiliate,
}: RegistryLandingProps) {
  const degraded = !categories || categories.size === 0
  const visitHref = affiliate
    ? affiliate.affiliate_url
    : addUtmParams(registry.url, "registry_overview")

  // The command names an item that installs for anyone: the first featured one,
  // or the first of the most relevant type. A registry with no such item gets
  // no command, only the way in where there is one.
  const candidates = degraded
    ? featuredItems
    : [
        ...featuredItems,
        ...sortByTypeRelevance(Array.from(categories!.keys())).flatMap(
          (slug) => categories!.get(slug) ?? []
        ),
      ]
  const installItemName =
    candidates.find((item) => !itemAvailability(item))?.name ?? null
  const closed = !installItemName && availability.closed > 0
  const installArg = installItemName
    ? getInstallCommand({ registry, itemName: installItemName, basePath })
    : null

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <ViewerHeader registry={registry} affiliate={affiliate} basePath={basePath} />

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1080px] space-y-10 px-4 py-8 md:px-6 md:py-12">
          <section className="flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start lg:gap-16">
            <LandingHero
              registry={registry}
              basePath={basePath}
              typesCount={categories?.size ?? 0}
              totalItems={totalItems}
              githubStats={githubStats}
              visitHref={visitHref}
              sponsored={Boolean(affiliate)}
            />
            {(installArg || closed || registry.pro) && (
              <div className="flex w-full max-w-[440px] flex-col gap-4">
                {installArg && (
                  <InstallCard installArg={installArg} availability={availability} />
                )}
                {closed && (
                  <AccessCard
                    registryName={registry.name}
                    availability={availability}
                    visitHref={visitHref}
                    sponsored={Boolean(affiliate)}
                  />
                )}
                {registry.pro && <ProCard pro={registry.pro} />}
              </div>
            )}
          </section>

          {featuredItems.length > 0 && (
            <FeaturedGrid
              items={featuredItems.slice(0, 6)}
              basePath={basePath}
            />
          )}

          {!degraded && (
            <BrowseByType categories={categories!} basePath={basePath} />
          )}

          {!degraded && <TagsSection tags={semanticCategories} />}
        </div>
      </main>
    </div>
  )
}
