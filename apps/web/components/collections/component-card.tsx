"use client"

import Link from "next/link"
import { ArrowUpRight, Star } from "lucide-react"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar"
import { Button } from "@workspace/ui/components/button"
import { AffiliateTag } from "@/components/affiliate-tag"
import { useAnalytics } from "@/hooks/use-analytics"
import { demoHref } from "@/lib/demo-link"
import { formatStars } from "@/lib/format-utils"
import {
  AVAILABILITY_LABELS,
  GROUP_LABELS,
  availabilityGroup,
} from "@/lib/item-availability"
import type { ComponentCollectionCard } from "@/lib/component-collections"

// One registry's answer to the need a collection is about. The registry comes
// first because it is what differs: every card on the page is a kanban board,
// and what someone weighs is whose, how it looks and what it is built with.
export function ComponentCard({
  card,
  position,
  query,
}: {
  card: ComponentCollectionCard
  /** Its place on the page, from 1. */
  position: number
  /** What to search the registry for to see the rest: "kanban". */
  query: string
}) {
  const { trackCollectionItemOpened, trackDemoClicked } = useAnalytics()
  const hasFooter = card.more > 0 || Boolean(card.demo) || Boolean(card.affiliate)

  return (
    <li className="relative flex flex-col border border-border-subtle bg-background transition-colors hover:border-border">
      <div className="flex items-center gap-1.5 px-4 pt-4">
        <Avatar className="size-4 shrink-0">
          {card.avatar && <AvatarImage src={card.avatar} alt="" />}
          <AvatarFallback className="bg-secondary text-muted-foreground text-[10px]">
            {card.registry.charAt(0).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <span className="truncate type-meta text-foreground">{card.registry}</span>
        {card.stars !== undefined && (
          <span className="ml-auto flex shrink-0 items-center gap-1 type-meta text-muted-foreground tabular-nums">
            <Star className="size-3" aria-hidden="true" />
            {formatStars(card.stars)}
            <span className="sr-only"> stars</span>
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1.5 px-4 pt-3 pb-4">
        <h2 className="type-card line-clamp-2 break-words">
          {/* The whole card opens the item; what sits above this link has
              its own z-index. No prefetch: a page holds dozens of these. */}
          <Link
            href={card.href}
            prefetch={false}
            onClick={() => trackCollectionItemOpened({ registry: card.registry, position })}
            className="after:absolute after:inset-0 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ring"
          >
            {card.title}
          </Link>
        </h2>
        {card.description && (
          <p className="line-clamp-3 text-[13px] text-foreground-secondary text-pretty">
            {card.description}
          </p>
        )}
        {/* At the bottom of the card, so it is in the same place along a row.
            Every card says it, free ones too: here the two sit side by side,
            with no section to tell them apart. */}
        <p className="mt-auto pt-1 type-meta text-muted-foreground">
          <span className="font-medium text-foreground">
            {GROUP_LABELS[availabilityGroup(card.availability)]}
          </span>
          {card.availability === "account" && ` · ${AVAILABILITY_LABELS.account}`}
          {card.builtWith.length > 0 && ` · Built with ${card.builtWith.join(", ")}`}
        </p>
      </div>

      {hasFooter && (
        <div className="flex min-h-11 items-center justify-between gap-3 border-t border-border-subtle px-4 py-2">
          {card.more > 0 ? (
            <Link
              href={`/?q=${encodeURIComponent(`${query} ${card.registry}`)}`}
              prefetch={false}
              className="relative z-10 -my-2 py-2 type-meta text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              {card.more} more
              <span className="sr-only"> from {card.registry}</span>
            </Link>
          ) : null}
          <div className="ml-auto flex items-center gap-2">
            {card.affiliate && <AffiliateTag />}
            {card.demo && (
              <Button
                asChild
                variant="secondary"
                size="sm"
                className="relative z-10 h-7 gap-1 px-2.5 text-xs"
              >
                {/* The two rels are described in lib/demo-link.ts. */}
                <a
                  href={demoHref(card.demo, "collection_preview", card.affiliate)}
                  target="_blank"
                  rel={card.affiliate ? "sponsored noopener" : "nofollow ugc noopener"}
                  onClick={() =>
                    trackDemoClicked({ surface: "collection", registry: card.registry })
                  }
                >
                  Preview
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                  <span className="sr-only">
                    {` ${card.title} on ${card.registry}'s site (opens in a new tab)`}
                  </span>
                </a>
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  )
}
