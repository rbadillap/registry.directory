'use client';

import Link from "next/link";
import { ExternalLink as ExternalLinkIcon, Package, Star } from "lucide-react";
import { GitHubIcon } from "@/components/icons/github";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter
} from "@workspace/ui/components/card";
import {
  Button,
} from "@workspace/ui/components/button";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar";
import type { DirectoryEntry, GitHubStats, RegistryStats, AffiliateConfig } from "@/lib/types";
import type { IndexedItem } from "@/lib/items-index";
import type { ItemIndexStatus } from "@/hooks/use-item-index";
import { addUtmParams } from "@/lib/utm-utils";
import { registryBasePath } from "@/lib/registry-path";
import { useAnalytics } from "@/hooks/use-analytics";
import { formatStars, formatRelativeTime } from "@/lib/format-utils";
import { SubmitRegistryCard } from "@/components/submit-registry-dialog";
import { ItemResults, type RegistrySite } from "@/components/item-results";

interface ResultClickData {
  result_type: "registry" | "item";
  result_name: string;
  result_position: number;
}

// Where a result leads, so the home can remember the way back to it.
export interface ResultTarget {
  href: string;
}

interface DirectoryListProps {
  entries: DirectoryEntry[];
  searchTerm?: string;
  addCardLabel?: string;
  showViewButton?: boolean;
  stats?: Record<string, RegistryStats>;
  githubStats?: Record<string, Omit<GitHubStats, "fetchedAt">>;
  affiliates?: Record<string, AffiliateConfig>;
  itemResults?: IndexedItem[];
  /** Only premium results are being shown, so an empty list says so. */
  premiumOnly?: boolean;
  /** Whether the item index behind itemResults has arrived yet. */
  itemsStatus?: ItemIndexStatus;
  onResultClick?: (data: ResultClickData, target: ResultTarget) => void;
  /** The parts of the item results to open from the start (a return to them). */
  itemsInitiallyExpanded?: string[];
  onItemsExpandedChange?: (expanded: string[]) => void;
  /** Registry sites by registry name, for the links that leave from a result. */
  sites?: Map<string, RegistrySite>;
}

export function DirectoryList({ entries, searchTerm = '', addCardLabel, showViewButton = false, stats, githubStats, affiliates, itemResults = [], premiumOnly = false, itemsStatus = 'ready', onResultClick, itemsInitiallyExpanded, onItemsExpandedChange, sites }: DirectoryListProps) {
  const { trackHomeRegistryVisit } = useAnalytics();
  const showAddCard = !searchTerm && addCardLabel;
  const hasItems = itemResults.length > 0;
  const hasRegistries = entries.length > 0;

  if (!hasRegistries && !hasItems && !showAddCard) {
    // Components are searched against an index that arrives separately.
    // Until it does, "nothing matches" is not something we know.
    const message = searchTerm
      ? itemsStatus === 'loading'
        ? 'Searching components…'
        : itemsStatus === 'error'
          ? 'Components could not be searched right now. Registries above still match.'
          : premiumOnly
            ? `Nothing premium matches "${searchTerm}". Turn off Premium only to see the rest.`
            : `No entries found matching "${searchTerm}"`
      : 'No entries available';

    return (
      <div className="w-full max-w-5xl mx-auto mt-12 px-4 text-center">
        <p className="text-muted-foreground text-sm font-mono">{message}</p>
      </div>
    );
  }

  return (
    <>
    {/* Registry cards — only shown when there are registry-level matches */}
    {hasRegistries && (
    <div className="w-full max-w-7xl mx-auto mt-6 md:mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 md:gap-5 px-2">
      {showAddCard && <SubmitRegistryCard label={addCardLabel} />}

      {entries.map((entry, index) => {
        const gh = entry.github_url ? githubStats?.[entry.github_url] : undefined;
        const s = stats?.[entry.url];
        const affiliate = affiliates?.[entry.url];

        // Viewer route for the Components tab
        const viewerHref = showViewButton ? registryBasePath(entry) : null;

        // Standard card (same layout for all, with an Affiliate ribbon where a link earns a commission)
        return (
          <div key={encodeURIComponent(entry.url)} className="h-full">
            <Card className="bg-background border border-border-subtle rounded-none overflow-hidden shadow-none hover:shadow-lg transition-shadow h-full flex flex-col relative">
              {affiliate && (
                <span className="absolute top-0 right-0 type-label text-muted-foreground bg-secondary border-b border-l border-border-subtle px-1.5 py-0.5 z-10">
                  Affiliate
                </span>
              )}
              <CardHeader className="flex flex-row items-start justify-between gap-2 bg-background pt-4 pb-2">
                <div className="flex items-center gap-2.5 flex-1 min-w-0">
                  {entry.github_profile ? (
                    <Avatar className="w-8 h-8 flex-shrink-0">
                      <AvatarImage src={entry.github_profile} alt="" />
                      <AvatarFallback className="bg-secondary text-muted-foreground text-xs">
                        {entry.name.charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  ) : (
                    <div className="flex-shrink-0">
                      <Package className="w-5 h-5 text-muted-foreground" aria-hidden="true" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <CardTitle className="type-card text-foreground truncate">
                      {entry.name}
                    </CardTitle>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0 mt-0.5">
                  {entry.github_url && (
                    <a
                      href={entry.github_url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`${entry.name} on GitHub`}
                      className="text-foreground-subtle hover:text-muted-foreground transition-colors"
                    >
                      <GitHubIcon className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <a
                    href={affiliate ? affiliate.affiliate_url : addUtmParams(entry.url, "registry_preview")}
                    target="_blank"
                    // A link that earns a commission declares it to crawlers
                    // too, not only in the ribbon a person can read.
                    rel={affiliate ? "sponsored noopener" : "noopener noreferrer"}
                    aria-label={`Visit ${entry.name} website`}
                    className="text-foreground-subtle hover:text-muted-foreground transition-colors"
                    onClick={() => trackHomeRegistryVisit({
                      registry: entry.name,
                      sponsored: Boolean(affiliate),
                    })}
                  >
                    <ExternalLinkIcon className="w-3.5 h-3.5" />
                  </a>
                </div>
              </CardHeader>
              <CardContent className="px-3 pb-3 pt-0 bg-background flex-1 flex flex-col justify-between">
                <CardDescription className="text-[13px] text-foreground-secondary line-clamp-2 text-pretty">
                  {entry.description}
                </CardDescription>
                {(gh || s) && (
                  <div className="mt-3 space-y-1">
                    <div className="flex items-center gap-1.5 type-meta text-muted-foreground">
                      {gh && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                          {formatStars(gh.stars)}
                        </span>
                      )}
                      {gh && s && (
                        <span className="text-foreground-subtle" aria-hidden="true">·</span>
                      )}
                      {s && (
                        <span className="tabular-nums">
                          {s.totalItems} {s.totalItems === 1 ? "item" : "items"}
                        </span>
                      )}
                    </div>
                    {gh && (
                      <p className="type-meta text-muted-foreground">
                        updated {formatRelativeTime(gh.lastCommit)}
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
              {viewerHref && (
                <CardFooter className="px-3 pt-0 pb-3 bg-background">
                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="w-full border-border hover:bg-accent hover:text-foreground h-8 text-xs"
                  >
                    <Link
                      href={viewerHref}
                      onClick={() => searchTerm && onResultClick?.({ result_type: "registry", result_name: entry.name, result_position: index }, { href: viewerHref })}
                    >
                      Explore
                    </Link>
                  </Button>
                </CardFooter>
              )}
            </Card>
          </div>
        );
      })}
    </div>
    )}

    {/* Item results, separated by what someone can do with them */}
    {hasItems && (
      <ItemResults
        key={searchTerm}
        items={itemResults}
        sites={sites}
        onItemClick={({ item, position }, href) =>
          onResultClick?.({ result_type: "item", result_name: item.name, result_position: position }, { href })
        }
        initiallyExpanded={itemsInitiallyExpanded}
        onExpandedChange={onItemsExpandedChange}
      />
    )}

    </>
  );
}
