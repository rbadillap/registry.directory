"use client"

import { ArrowUpRight, Lock } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { useAnalytics } from "@/hooks/use-analytics"
import type { AvailabilitySummary } from "@/lib/item-availability"

interface AccessCardProps {
  registryName: string
  availability: AvailabilitySummary
  // The registry's site, through its referral link or tagged with UTM.
  visitHref: string
  // The link earns a commission: it declares so, and sends the referrer.
  sponsored: boolean
}

const ASKS = {
  license: "a license",
  account: "a free account",
  gated: "a login or a license",
} as const

// Where the install command goes on a registry that serves nothing without an
// account: the command would only answer 401, so what comes first is how to
// get in.
export function AccessCard({ registryName, availability, visitHref, sponsored }: AccessCardProps) {
  const analytics = useAnalytics()

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface/50">
      <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
        <span className="font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
          Install
        </span>
        <Lock className="size-3.5 text-muted-foreground" aria-hidden="true" />
      </div>
      <div className="space-y-4 px-4 pb-4 pt-3.5">
        <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
          <span className="text-foreground">
            {registryName} asks for {ASKS[availability.ask]} to install its items.
          </span>{" "}
          You can browse the whole catalog here first.
        </p>
        <Button asChild size="sm">
          <a
            href={visitHref}
            target="_blank"
            rel={sponsored ? "sponsored noopener" : "noopener noreferrer"}
            onClick={() => analytics.trackRegistryVisit({ sponsored })}
          >
            Get access at {registryName}
            <ArrowUpRight aria-hidden="true" />
          </a>
        </Button>
      </div>
    </div>
  )
}
