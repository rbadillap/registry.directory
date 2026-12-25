"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Package } from "lucide-react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@workspace/ui/components/card";
import { Button } from "@workspace/ui/components/button";
import { Avatar, AvatarFallback, AvatarImage } from "@workspace/ui/components/avatar";
import { cn } from "@workspace/ui/lib/utils";
import type { AffiliateConfig } from "@/lib/types";
import type { IndexedItem } from "@/lib/items-index";
import { accessHref, demoHref } from "@/lib/demo-link";
import { ACCESS_ACTIONS, AVAILABILITY_LABELS, GROUP_LABELS } from "@/lib/item-availability";
import { sectionResults, type ClosedRegistry, type RankedItem } from "@/lib/search-sections";
import { REGISTRY_TYPE_LABELS, REGISTRY_TYPE_ICONS } from "@/lib/registry-mappings";
import { useAnalytics, type DemoSurface } from "@/hooks/use-analytics";
import { AvailabilityBadge } from "@/components/availability-badge";
import { AffiliateTag } from "@/components/affiliate-tag";

/** A registry's own site, for the links that leave from a result. */
export interface RegistrySite {
  url: string;
  /** Its referral partnership, when there is one. */
  affiliate?: AffiliateConfig;
}

export interface ItemResultsProps {
  items: IndexedItem[];
  /** Registry sites by registry name. */
  sites?: Map<string, RegistrySite>;
  onItemClick?: (result: RankedItem, href: string) => void;
  /** The parts already open when the list mounts (a return to it). */
  initiallyExpanded?: string[];
  onExpandedChange?: (expanded: string[]) => void;
}

// How much of each part shows before anyone asks for more.
const FIRST_PAGE = 12;
const FIRST_REGISTRIES = 4;
const FIRST_OF_REGISTRY = 3;

// The parts that open, by name. A registry's own list is opened by its path,
// which always starts with a slash and so never collides with these.
const OPEN = "open";
const REGISTRIES = "registries";
const UNCONFIRMED = "unconfirmed";

export function ItemResults({
  items,
  sites,
  onItemClick,
  initiallyExpanded = [],
  onExpandedChange,
}: ItemResultsProps) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const { open, closed, closedCount, unconfirmed } = useMemo(() => sectionResults(items), [items]);

  // Reported on mount too: a new search remounts this list collapsed.
  useEffect(() => {
    onExpandedChange?.(expanded);
  }, [expanded, onExpandedChange]);

  const isOpen = (part: string) => expanded.includes(part);
  const show = (part: string) => setExpanded((parts) => [...parts, part]);

  // With nothing to tell apart, it is one list of components.
  const split = closed.length > 0 || unconfirmed.length > 0;
  // Beside what registries keep on their own sites, the free results start as
  // a single row, so that the next section is in reach. They are cut by CSS
  // and not by count: a row is a different number of cards on each screen.
  const singleRow = closed.length > 0 && !isOpen(OPEN);
  const openShown = isOpen(OPEN) ? open : open.slice(0, singleRow ? 4 : FIRST_PAGE);
  const registriesShown = isOpen(REGISTRIES) ? closed : closed.slice(0, FIRST_REGISTRIES);
  const unconfirmedShown = isOpen(UNCONFIRMED) ? unconfirmed : unconfirmed.slice(0, 4);

  return (
    <div className="w-full max-w-7xl mx-auto mt-8 px-2 space-y-10">
      {open.length > 0 && (
        <section>
          {split ? (
            <SectionHeading
              title={GROUP_LABELS.open}
              count={countOf(open.length, "component")}
              description="No account needed."
            />
          ) : (
            <div className="flex items-center gap-2 mb-4">
              {/* h2, not h3: in the searching state this is the first heading
                  after the page h1, so an h3 would skip a level. */}
              <h2 className="text-sm font-normal font-mono text-muted-foreground">
                Components found
              </h2>
              <span className="text-xs font-mono text-foreground-subtle">
                {countOf(open.length, "result")}
              </span>
            </div>
          )}
          <ResultGrid>
            {openShown.map((result, index) => (
              <ResultCard
                key={resultHref(result)}
                result={result}
                site={sites?.get(result.item.registry.name)}
                onItemClick={onItemClick}
                className={singleRow ? ROW_CUT[index] : undefined}
              />
            ))}
          </ResultGrid>
          {/* The control follows the results and never covers them: nothing
              that announces more should dim what is already being read. */}
          {!isOpen(OPEN) && open.length > (singleRow ? 2 : FIRST_PAGE) && (
            <ShowMore
              onClick={() => show(OPEN)}
              // Where the row holds everything there is, there is no more.
              className={singleRow ? MORE_THAN_A_ROW[open.length] : undefined}
            >
              {singleRow ? `Show all ${open.length}` : `Show ${open.length - FIRST_PAGE} more`}
            </ShowMore>
          )}
        </section>
      )}

      {closed.length > 0 && (
        <section>
          <SectionHeading
            title={GROUP_LABELS.closed}
            count={countOf(closedCount, "component")}
            description="Get these from each registry."
          />
          <ul className="border border-border-subtle divide-y divide-border">
            {registriesShown.map((entry) => (
              <ClosedRegistryResults
                key={entry.registry.basePath}
                entry={entry}
                site={sites?.get(entry.registry.name)}
                expanded={isOpen(entry.registry.basePath)}
                onExpand={() => show(entry.registry.basePath)}
                onItemClick={onItemClick}
              />
            ))}
          </ul>
          {closed.length > registriesShown.length && (
            <ShowMore onClick={() => show(REGISTRIES)}>
              Show {countOf(closed.length - registriesShown.length, "more registry", "more registries")}
            </ShowMore>
          )}
        </section>
      )}

      {unconfirmed.length > 0 && (
        <section>
          <SectionHeading
            title={GROUP_LABELS.unconfirmed}
            count={countOf(unconfirmed.length, "component")}
            description="Not checked yet, or no longer served by their registry."
          />
          <ResultGrid>
            {unconfirmedShown.map((result) => (
              <ResultCard
                key={resultHref(result)}
                result={result}
                site={sites?.get(result.item.registry.name)}
                onItemClick={onItemClick}
              />
            ))}
          </ResultGrid>
          {unconfirmed.length > unconfirmedShown.length && (
            <ShowMore onClick={() => show(UNCONFIRMED)}>
              Show {unconfirmed.length - unconfirmedShown.length} more
            </ShowMore>
          )}
        </section>
      )}
    </div>
  );
}

// One row of the grid below: two cards stacked on a phone, then as many as
// the grid has columns.
const ROW_CUT = ["", "", "hidden lg:block", "hidden xl:block"];
const MORE_THAN_A_ROW: Record<number, string | undefined> = {
  3: "lg:hidden",
  4: "xl:hidden",
};

function countOf(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

function resultHref({ item }: RankedItem): string {
  return `${item.registry.basePath}/${item.name}`;
}

function SectionHeading({
  title,
  count,
  description,
}: {
  title: string;
  count: string;
  description: string;
}) {
  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-baseline gap-x-2.5">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{title}</h2>
        <span className="text-xs font-mono tabular-nums text-muted-foreground">{count}</span>
      </div>
      <p className="mt-0.5 text-[13px] text-muted-foreground text-pretty">{description}</p>
    </div>
  );
}

function ResultGrid({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-5">
      {children}
    </div>
  );
}

function ShowMore({
  onClick,
  className,
  children,
}: {
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex justify-center pt-6", className)}>
      <button
        type="button"
        onClick={onClick}
        className="text-xs font-mono text-muted-foreground border border-border px-4 py-2 hover:border-ring hover:text-foreground transition-colors"
      >
        {children}
      </button>
    </div>
  );
}

function RegistryAvatar({
  registry,
  className,
}: {
  registry: IndexedItem["registry"];
  className?: string;
}) {
  return (
    <Avatar className={cn("flex-shrink-0", className)}>
      {registry.avatarUrl && <AvatarImage src={registry.avatarUrl} alt="" />}
      <AvatarFallback className="bg-secondary text-muted-foreground text-[10px]">
        {registry.name.charAt(0)}
      </AvatarFallback>
    </Avatar>
  );
}

// The author's page for the item. noopener without noreferrer, on purpose:
// authors should see that their visitors came from the directory.
function DemoLink({
  item,
  affiliate,
  campaign,
  surface,
  className,
}: {
  item: IndexedItem & { demo: string };
  affiliate?: AffiliateConfig;
  campaign: string;
  surface: DemoSurface;
  className?: string;
}) {
  const { trackDemoClicked } = useAnalytics();
  return (
    <Button
      asChild
      variant="secondary"
      size="sm"
      className={cn("h-7 gap-1 px-2.5 text-xs", className)}
    >
      <a
        href={demoHref(item.demo, campaign, affiliate)}
        target="_blank"
        rel={affiliate ? "sponsored noopener" : "nofollow ugc noopener"}
        onClick={() => trackDemoClicked({ surface, registry: item.registry.name })}
      >
        Preview
        <ArrowUpRight className="size-3" aria-hidden="true" />
        <span className="sr-only">
          {` ${item.title || item.name} on ${item.registry.name}'s site (opens in a new tab)`}
        </span>
      </a>
    </Button>
  );
}

function hasDemo(item: IndexedItem): item is IndexedItem & { demo: string } {
  return Boolean(item.demo);
}

// One registry's results that need its access: whose they are, the way in,
// and a few of them by name, so that there is something to want before
// deciding whether to go.
function ClosedRegistryResults({
  entry: { registry, items, ask },
  site,
  expanded,
  onExpand,
  onItemClick,
}: {
  entry: ClosedRegistry;
  site?: RegistrySite;
  expanded: boolean;
  onExpand: () => void;
  onItemClick?: ItemResultsProps["onItemClick"];
}) {
  const { trackAccessClicked } = useAnalytics();
  const affiliate = site?.affiliate;
  const shown = expanded ? items : items.slice(0, FIRST_OF_REGISTRY);

  return (
    <li className="px-3 py-3.5 md:px-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <RegistryAvatar registry={registry} className="size-6" />
          <div className="flex min-w-0 flex-col sm:flex-row sm:items-baseline sm:gap-2.5">
            <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold text-foreground">
              <Link href={`${registry.basePath}#access`} className="truncate hover:underline">
                {registry.name}
              </Link>
              {affiliate && <AffiliateTag />}
            </h3>
            <p className="truncate text-xs tabular-nums text-muted-foreground">
              {countOf(items.length, "component")}
            </p>
          </div>
        </div>
        {site && (
          <Button asChild variant="outline" size="sm" className="h-8 shrink-0 text-xs">
            <a
              href={accessHref({ url: site.url, affiliate, campaign: "search_access" })}
              target="_blank"
              rel={affiliate ? "sponsored noopener" : "noopener noreferrer"}
              onClick={() => trackAccessClicked({ surface: "search", registry: registry.name })}
            >
              <span>
                {ACCESS_ACTIONS[ask]}
                <span className="max-sm:sr-only"> at {registry.name}</span>
              </span>
              <ArrowUpRight className="size-3" aria-hidden="true" />
            </a>
          </Button>
        )}
      </div>

      <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((result, index) => {
          const { item } = result;
          const href = resultHref(result);
          return (
            <li
              key={href}
              className={cn(
                "flex min-w-0 items-center gap-2 bg-secondary/50 py-2 pl-3 pr-2",
                // Two on a phone and on a small screen, three in a row of three.
                !expanded && index === 2 && "max-lg:hidden",
                expanded && "list-row-deferred"
              )}
            >
              <Link
                href={href}
                onClick={() => onItemClick?.(result, href)}
                className="group min-w-0 flex-1"
              >
                <span className="block truncate text-[13px] font-medium text-foreground group-hover:underline">
                  {item.title || item.name}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {/* A free account costs nothing, and Premium alone would
                      suggest that it does. */}
                  {item.availability === "account" && (
                    <span className="font-medium text-foreground">
                      {AVAILABILITY_LABELS.account} ·{" "}
                    </span>
                  )}
                  {item.description || item.name}
                </span>
              </Link>
              {hasDemo(item) && (
                <DemoLink
                  item={item}
                  affiliate={affiliate}
                  campaign="search_access"
                  surface="search_access"
                  className="shrink-0 bg-background hover:bg-accent"
                />
              )}
            </li>
          );
        })}
      </ul>
      {!expanded && items.length > 2 && (
        <button
          type="button"
          onClick={onExpand}
          className={cn(
            "mt-3 text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline",
            items.length === FIRST_OF_REGISTRY && "lg:hidden"
          )}
        >
          Show all {items.length} from {registry.name}
        </button>
      )}
    </li>
  );
}

function ResultCard({
  result,
  site,
  onItemClick,
  className,
}: {
  result: RankedItem;
  site?: RegistrySite;
  onItemClick?: ItemResultsProps["onItemClick"];
  className?: string;
}) {
  const { item } = result;
  const href = resultHref(result);
  const itemTypeSlug = item.type.replace("registry:", "");
  const typeLabel = REGISTRY_TYPE_LABELS[itemTypeSlug] || itemTypeSlug;
  const TypeIcon = REGISTRY_TYPE_ICONS[itemTypeSlug] || Package;

  return (
    // Expanding a broad search can put thousands of these on the page. The
    // browser skips layout and paint for the ones below the fold; the
    // intrinsic size keeps the scrollbar honest, and auto lets it remember
    // the real height once measured.
    <div className={cn("result-card-deferred relative", className)}>
      <Link href={href} onClick={() => onItemClick?.(result, href)} className="block h-full">
        <Card className="bg-background border border-border-subtle rounded-none overflow-hidden shadow-none hover:shadow-lg hover:border-border transition-all h-full flex flex-col">
          <CardHeader className="bg-background pt-3 pb-2 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <RegistryAvatar registry={item.registry} className="size-4" />
                <span className="type-meta text-muted-foreground truncate">
                  {item.registry.name}
                </span>
              </div>
              <span className="flex-shrink-0" role="img" aria-label={typeLabel} title={typeLabel}>
                <TypeIcon className="w-3.5 h-3.5 text-foreground-subtle" aria-hidden="true" />
              </span>
            </div>
            {/* The title reads as the item's name, the slug as what installs
                it — the same pairing the category list uses. A title that
                only repeats the slug is not shown twice. */}
            <div className="min-w-0">
              <CardTitle className="type-card text-foreground truncate">
                {item.title || item.name}
              </CardTitle>
              {item.title && item.title.toLowerCase() !== item.name.toLowerCase() && (
                <p className="font-mono text-xs text-muted-foreground truncate">{item.name}</p>
              )}
            </div>
          </CardHeader>
          <CardContent
            className={cn(
              "px-3 pt-0 bg-background flex-1",
              item.demo || item.availability ? "pb-12" : "pb-3"
            )}
          >
            {item.description && (
              <CardDescription className="text-[13px] text-foreground-secondary line-clamp-2 text-pretty">
                {item.description}
              </CardDescription>
            )}
            {item.categories.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-2">
                {item.categories.map((cat) => (
                  <span
                    key={cat}
                    className="type-meta text-muted-foreground bg-secondary px-1.5 py-0.5"
                  >
                    {cat}
                  </span>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
        {/* Which of the two reasons an unconfirmed item has. */}
        {item.availability && (
          <AvailabilityBadge
            availability={item.availability}
            className="absolute bottom-3 left-3 h-7"
          />
        )}
      </Link>
      {/* Beside the card's link, not inside it: a link cannot hold another.
          It opens the author's demo straight from the results, so several can
          be compared without opening each item. The order of the results does
          not change for it. */}
      {hasDemo(item) && (
        <DemoLink
          item={item}
          affiliate={site?.affiliate}
          campaign="card_preview"
          surface="card"
          className="absolute bottom-3 right-3"
        />
      )}
    </div>
  );
}
