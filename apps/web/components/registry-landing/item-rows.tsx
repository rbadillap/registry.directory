"use client"

import Link from "next/link"
import { ArrowRight, ArrowUpRight } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { AvailabilityBadge } from "@/components/availability-badge"
import { useAnalytics } from "@/hooks/use-analytics"
import type { ItemAvailability } from "@/lib/item-availability"
import { CopyButton } from "./copy-button"

export interface ItemRow {
  name: string
  title?: string
  description?: string
  href: string
  /** The command that installs it, for an item anyone can install. */
  command?: string
  /** Its page on the registry's own site, already tagged. */
  demoHref?: string
  /** Said beside the name: why it is not confirmed, or that it takes a free account. */
  availability?: ItemAvailability
}

// The first items of a tab, one per line, each ending in what there is to do
// with it: copy the command, see it on its registry's site, or just open it.
export function ItemRows({ rows, sponsored }: { rows: ItemRow[]; sponsored: boolean }) {
  const analytics = useAnalytics()

  return (
    <ul className="divide-y divide-border border border-border">
      {rows.map((row) => {
        const label = row.title || row.name
        return (
          <li key={row.name} className="flex items-center gap-3 pr-3 transition-colors hover:bg-accent md:pr-4">
            <Link href={row.href} className="min-w-0 flex-1 py-3 pl-3 md:pl-4">
              <span className="block truncate text-sm font-semibold text-foreground">{label}</span>
              <span className="block truncate text-[13px] text-muted-foreground">
                {row.description || row.name}
              </span>
            </Link>
            {row.availability && <AvailabilityBadge availability={row.availability} />}
            {row.command ? (
              <CopyButton
                text={row.command}
                label={`Copy the install command for ${label}`}
                onCopy={() => analytics.trackCodeCopied({ via: "install" })}
              />
            ) : row.demoHref ? (
              <Button asChild variant="secondary" size="sm" className="h-7 shrink-0 gap-1 px-2.5 text-xs">
                {/* noopener without noreferrer, on purpose: authors should see
                    that their visitors came from the directory. */}
                <a
                  href={row.demoHref}
                  target="_blank"
                  rel={sponsored ? "sponsored noopener" : "nofollow ugc noopener"}
                  onClick={() => analytics.trackDemoClicked({ surface: "registry_access" })}
                >
                  Preview
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                  <span className="sr-only"> {label} (opens in a new tab)</span>
                </a>
              </Button>
            ) : (
              <ArrowRight className="size-3.5 shrink-0 text-foreground-faint" aria-hidden="true" />
            )}
          </li>
        )
      })}
    </ul>
  )
}
