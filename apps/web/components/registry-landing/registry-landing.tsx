import { ViewerHeader } from "@/components/viewer/viewer-header"
import { accessHref, demoHref } from "@/lib/demo-link"
import { addUtmParams } from "@/lib/utm-utils"
import { getInstallCommand } from "@/lib/install-command"
import { sortByTypeRelevance } from "@/lib/registry-mappings"
import type { RegistryViewItem } from "@/lib/registry-data"
import type { InstallSetup } from "@/lib/install-setup"
import {
  GROUP_LABELS,
  availabilityGroup,
  itemAvailability,
  type AvailabilityGroup,
  type AvailabilitySummary,
} from "@/lib/item-availability"
import type { AffiliateConfig, DirectoryEntry } from "@/lib/types"
import type { SemanticCategory } from "@/lib/landing-data"
import { LandingHero } from "./landing-hero"
import { AccessBanner } from "./access-banner"
import { AccessTabs, type AccessTab } from "./access-tabs"
import { InstallCard } from "./install-card"
import { ProCard } from "./pro-card"
import { FeaturedGrid } from "./featured-grid"
import { ItemRows } from "./item-rows"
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
  /** Items' own pages on the registry's site, by item name. */
  demos?: Record<string, string>
  /** What a project runs once before installing, by the items that need it. */
  installSetups?: Record<string, InstallSetup>
}

// How many items of each tab are listed before its types take over.
const ROWS_PER_TAB = 10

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
  demos = {},
  installSetups = {},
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
  // Tabs only where there is something to tell apart. A registry anyone can
  // install from has one kind of item, and its page says so by not asking.
  const split = !degraded && availability.closed + availability.unverified > 0
  const installArg = installItemName
    ? getInstallCommand({ registry, itemName: installItemName, basePath })
    : null
  const itemsWithSetup = Object.keys(installSetups).length

  function tabs(): AccessTab[] {
    const groups: Record<AvailabilityGroup, RegistryViewItem[]> = {
      open: [],
      closed: [],
      unconfirmed: [],
    }
    // The author's featured picks lead, then the types people look for first.
    for (const item of new Set(candidates)) {
      groups[availabilityGroup(itemAvailability(item))].push(item)
    }

    // What can be seen working on the registry's site before going for access.
    groups.closed.sort((a, b) => Number(b.name in demos) - Number(a.name in demos))

    const panel = (group: AvailabilityGroup) => {
      const items = groups[group]
      const inGroup = new Set(items)
      return (
        <>
          <ItemRows
            sponsored={Boolean(affiliate)}
            rows={items.slice(0, ROWS_PER_TAB).map((item) => {
              const demo = demos[item.name]
              return {
                name: item.name,
                title: item.title,
                description: item.description,
                href: `${basePath}/${item.name}`,
                // An item that needs a step first gets no command here: its
                // page has the room to show both, in order.
                ...(group === "open" && !(item.name in installSetups) && {
                  command: `npx shadcn@latest add ${getInstallCommand({ registry, itemName: item.name, basePath })}`,
                }),
                ...(group === "closed" &&
                  demo && { demoHref: demoHref(demo, "registry_access", affiliate) }),
                // Why it is not confirmed, or that all it takes is a free account.
                ...((group === "unconfirmed" || itemAvailability(item) === "account") && {
                  availability: itemAvailability(item),
                }),
              }
            })}
          />
          <BrowseByType
            basePath={basePath}
            categories={
              new Map(
                Array.from(categories!, ([slug, typed]) => [
                  slug,
                  typed.filter((item) => inGroup.has(item)),
                ])
              )
            }
          />
        </>
      )
    }

    const all: AccessTab[] = [
      { id: "install", label: GROUP_LABELS.open, count: groups.open.length, content: panel("open") },
      {
        id: "access",
        label: GROUP_LABELS.closed,
        count: groups.closed.length,
        content: (
          <>
            <AccessBanner
              registryName={registry.name}
              ask={availability.ask}
              href={accessHref({ url: registry.url, campaign: "registry_access", affiliate })}
              sponsored={Boolean(affiliate)}
            />
            {panel("closed")}
          </>
        ),
      },
      {
        id: "unconfirmed",
        label: GROUP_LABELS.unconfirmed,
        count: groups.unconfirmed.length,
        content: (
          <>
            <p className="text-sm text-pretty text-muted-foreground">
              Not checked yet, or no longer served by {registry.name}. Some may ask for an
              account or a license.
            </p>
            {panel("unconfirmed")}
          </>
        ),
      },
    ]
    return all.filter((tab) => tab.count > 0)
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <ViewerHeader registry={registry} affiliate={affiliate} basePath={basePath} />

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[1080px] space-y-10 px-4 py-8 md:px-6 md:py-12">
          <section className="flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_440px] lg:items-start lg:gap-x-16 lg:gap-y-10">
            <LandingHero
              registry={registry}
              basePath={basePath}
              typesCount={categories?.size ?? 0}
              totalItems={totalItems}
              githubStats={githubStats}
              visitHref={visitHref}
              sponsored={Boolean(affiliate)}
            />
            {/* Second in the page and across the foot of the grid: on a phone
                it comes right after the registry's name, above the cards. */}
            {split && <AccessTabs tabs={tabs()} className="lg:col-span-2 lg:row-start-2" />}
            {(installArg || registry.pro) && (
              <div className="flex w-full max-w-[440px] flex-col gap-4 lg:col-start-2 lg:row-start-1">
                {installArg && (
                  <InstallCard
                    registryName={registry.name}
                    installArg={installArg}
                    setup={installSetups[installItemName!]}
                    itemsWithSetup={itemsWithSetup}
                    // Only where it is true of every item: elsewhere the tabs
                    // below say how far the command reaches.
                    totalItems={
                      availability.open === totalItems && itemsWithSetup === 0
                        ? totalItems
                        : undefined
                    }
                  />
                )}
                {registry.pro && <ProCard pro={registry.pro} />}
              </div>
            )}
          </section>

          {!split && featuredItems.length > 0 && (
            <FeaturedGrid
              items={featuredItems.slice(0, 6)}
              basePath={basePath}
            />
          )}

          {!split && !degraded && (
            <BrowseByType categories={categories!} basePath={basePath} />
          )}

          {!degraded && <TagsSection tags={semanticCategories} />}
        </div>
      </main>
    </div>
  )
}
