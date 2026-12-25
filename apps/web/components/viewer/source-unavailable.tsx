"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowUpRight, Clock, FileX, Lock, RotateCw } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { Avatar, AvatarFallback, AvatarImage } from "@workspace/ui/components/avatar"
import { needsAccess, type ItemAvailability } from "@/lib/item-availability"

// Why an item's source is not on screen, said where the source would be.
// One card, several voices: what changes between them is what happened and the
// one thing to do next, not the layout. Each says only what is known: a
// refusal is not proof that an item is paid, and an unanswered request is
// not proof that it is gone.
export type SourceUnavailableKind = ItemAvailability | "error"

interface SourceUnavailableProps {
  kind: SourceUnavailableKind
  registryName: string
  /** Shown on what the registry gives access to: it is its door, not ours. */
  registryAvatarUrl?: string
  // The registry's site, through its referral link or tagged with UTM.
  visitHref: string
  // The link earns a commission: it declares so, and sends the referrer.
  sponsored: boolean
  onVisit: () => void
  categoryHref: string
  categoryLabel: string
  onRetry: () => void
  errorMessage?: string
  // The item's title or name.
  itemLabel: string
  // Secondary actions, such as a Preview of the author's demo.
  actions?: ReactNode
}

const ICONS = {
  license: Lock,
  account: Lock,
  gated: Lock,
  gone: FileX,
  unverified: Clock,
  error: RotateCw,
} as const

// Bars of varying length standing in for code: the shape of a file, never
// its content. Blurred behind the card, they say "the source would be here"
// without pretending to show any.
const PLACEHOLDER_LINES = [62, 38, 0, 74, 55, 81, 46, 0, 68, 33, 77, 52, 0, 59, 41, 70, 36, 64, 0, 48, 72, 29]

export function SourceUnavailable({
  kind,
  registryName,
  registryAvatarUrl,
  visitHref,
  sponsored,
  onVisit,
  categoryHref,
  categoryLabel,
  onRetry,
  errorMessage,
  itemLabel,
  actions,
}: SourceUnavailableProps) {
  const Icon = ICONS[kind]

  const visit = (label: string, variant: "default" | "outline") => (
    <Button asChild size="sm" variant={variant}>
      <a
        href={visitHref}
        target="_blank"
        // The same rule as every Visit link: an affiliate link sends the
        // referrer, so the vendor sees where the visit came from; noopener
        // stays on every external link.
        rel={sponsored ? "sponsored noopener" : "noopener noreferrer"}
        onClick={onVisit}
      >
        {label}
        <ArrowUpRight aria-hidden="true" />
      </a>
    </Button>
  )

  const content = {
    // Not errors: the item is there for whoever has access, and the way to it
    // is one click away. Only the author can say which kind of access; without
    // their word, a refusal could be either.
    license: {
      title: `${itemLabel} needs a ${registryName} license`,
      description: `Get a license at ${registryName} to see its source and install it.`,
      primary: visit(`Get a license at ${registryName}`, "default"),
      secondary: null,
    },
    account: {
      title: `${itemLabel} needs a free ${registryName} account`,
      description: `Sign in at ${registryName} to see its source and install it.`,
      primary: visit(`Sign in at ${registryName}`, "default"),
      secondary: null,
    },
    gated: {
      title: `${itemLabel} needs access from ${registryName}`,
      description: `Sign in or get a license at ${registryName} to see its source and install it.`,
      primary: visit(`Get access at ${registryName}`, "default"),
      secondary: null,
    },
    gone: {
      title: `${registryName} no longer serves ${itemLabel}`,
      description: `It's still listed in ${registryName}'s index, but asking for it returns nothing, so it can't be installed.`,
      primary: (
        <Button asChild size="sm">
          <Link href={categoryHref}>
            Other {categoryLabel.toLowerCase()} from {registryName}
          </Link>
        </Button>
      ),
      secondary: visit(`Visit ${registryName}`, "outline"),
    },
    unverified: {
      title: "Access not checked yet",
      description: `We haven't been able to ask ${registryName} for ${itemLabel} yet, so it may need a login or a license. Its source will show here if it doesn't.`,
      primary: visit(`Visit ${registryName}`, "default"),
      secondary: null,
    },
    error: {
      title: "Couldn't load the source",
      description: `${errorMessage ? `${errorMessage} ` : ""}The rest of this page comes from the directory's own catalog.`,
      primary: (
        <Button size="sm" onClick={onRetry}>
          <RotateCw aria-hidden="true" />
          Try again
        </Button>
      ),
      secondary: null,
    },
  }[kind]

  return (
    <div className="relative h-full overflow-hidden bg-background">
      <div aria-hidden="true" className="absolute inset-0 space-y-2.5 px-6 py-6 blur-[3px]">
        {PLACEHOLDER_LINES.map((width, index) => (
          <div
            key={index}
            className="h-2.5 rounded-sm bg-muted-foreground/15"
            style={{ width: width ? `${width}%` : 0, marginLeft: index % 4 === 1 ? "1.5rem" : 0 }}
          />
        ))}
      </div>

      <div className="relative flex h-full items-center justify-center p-4">
        <section
          role="status"
          aria-labelledby="source-unavailable-title"
          className="w-full max-w-sm rounded-lg border border-border bg-background/95 p-6 text-center shadow-lg backdrop-blur-sm"
        >
          <div className="mx-auto mb-4 flex size-10 items-center justify-center rounded-full border border-border bg-muted">
            {registryAvatarUrl && needsAccess(kind === "error" ? undefined : kind) ? (
              <Avatar className="size-full">
                <AvatarImage src={registryAvatarUrl} alt="" />
                <AvatarFallback className="bg-secondary text-sm text-muted-foreground">
                  {registryName.charAt(0)}
                </AvatarFallback>
              </Avatar>
            ) : (
              <Icon className="size-4 text-foreground" aria-hidden="true" />
            )}
          </div>
          <h2
            id="source-unavailable-title"
            className="text-base font-medium text-foreground text-balance"
          >
            {content.title}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground text-pretty">
            {content.description}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {content.primary}
            {kind !== "error" && actions}
            {content.secondary}
          </div>
        </section>
      </div>
    </div>
  )
}
