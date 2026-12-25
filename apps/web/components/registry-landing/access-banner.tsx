"use client"

import { ArrowUpRight } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { AffiliateTag } from "@/components/affiliate-tag"
import { useAnalytics } from "@/hooks/use-analytics"
import { ACCESS_ACTIONS, type AvailabilitySummary } from "@/lib/item-availability"

const TERMS = {
  license: "its own license",
  account: "its own free account",
  gated: "its own account or license",
} as const

// Whose items these are and how to get them, above the list of them. The
// registry is the one that gives access, so its name is in every part of it.
export function AccessBanner({
  registryName,
  ask,
  href,
  sponsored,
}: {
  registryName: string
  ask: AvailabilitySummary["ask"]
  // The registry's site, through its referral link or tagged with UTM.
  href: string
  // The link earns a commission: it declares so, and sends the referrer.
  sponsored: boolean
}) {
  const analytics = useAnalytics()

  return (
    <div className="flex flex-col items-start gap-3 bg-secondary px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-pretty text-foreground">
        {registryName} gives access to these on its own site, with {TERMS[ask]}.
      </p>
      <div className="flex shrink-0 items-center gap-3">
        <Button asChild size="sm">
          <a
            href={href}
            target="_blank"
            rel={sponsored ? "sponsored noopener" : "noopener noreferrer"}
            onClick={() => analytics.trackAccessClicked({ surface: "registry" })}
          >
            {ACCESS_ACTIONS[ask]} at {registryName}
            <ArrowUpRight aria-hidden="true" />
          </a>
        </Button>
        {sponsored && <AffiliateTag className="bg-background sm:order-first" />}
      </div>
    </div>
  )
}
