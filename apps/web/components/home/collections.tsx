'use client'

import Link from "next/link"
import { Star } from "lucide-react"
import {
  PRO_OFFERING_LABELS,
  REGISTRY_TYPE_LABELS,
  typeToSlug,
} from "@/lib/registry-mappings"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar"
import type { Collection, CollectionCard } from "@/lib/registry-data"

// The collections of registries, from data/collections.json. The ones of
// components, which come first and move, are in component-collections.tsx.

function formatCount(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n)
}

// ---------------------------------------------------------------------------
// Collection header — the criterion line is the signature: the query that
// produced the group, rendered as a specimen label.
// ---------------------------------------------------------------------------

export function CollectionHeader({
  collection,
}: {
  collection: Pick<Collection, "title" | "standfirst">
}) {
  return (
    <header className="flex flex-col gap-1.5">
      <h2 className="type-section text-balance">{collection.title}</h2>
      <p className="text-sm text-muted-foreground max-w-xl text-pretty">
        {collection.standfirst}
      </p>
    </header>
  )
}

// ---------------------------------------------------------------------------
// Registry cards
// ---------------------------------------------------------------------------

function MetaRow({ registry }: { registry: CollectionCard }) {
  const parts: string[] = []
  if (registry.itemCount) parts.push(`${formatCount(registry.itemCount)} items`)
  // The indexer sends registry:* keys; the words live here.
  if (registry.types?.length) {
    parts.push(
      registry.types
        .map((type) => {
          const slug = typeToSlug(type)
          return (slug && REGISTRY_TYPE_LABELS[slug]) || type.replace("registry:", "")
        })
        .join(" · ")
    )
  }
  return (
    <div className="flex flex-col gap-1 type-meta text-muted-foreground">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate">{parts.join(" · ")}</span>
        {typeof registry.stars === "number" && (
          <span className="flex items-center gap-1 shrink-0">
            <Star className="size-3" aria-hidden="true" />
            {formatCount(registry.stars)}
          </span>
        )}
      </div>
      {registry.updated && (
        <span className="text-muted-foreground">{registry.updated}</span>
      )}
    </div>
  )
}

function ProChips({ registry }: { registry: CollectionCard }) {
  if (!registry.pro?.length) return null
  return (
    <div className="flex flex-wrap gap-1">
      {registry.pro.map((chip) => (
        <span
          key={chip}
          className="type-label text-muted-foreground border border-border-subtle px-1.5 py-0.5"
        >
          {PRO_OFFERING_LABELS[chip] ?? chip}
        </span>
      ))}
    </div>
  )
}

function RegistryCard({
  registry,
  lead = false,
}: {
  registry: CollectionCard
  lead?: boolean
}) {
  return (
    <Link
      href={registry.href}
      className={`group relative flex h-full flex-col justify-between gap-4 border border-border-subtle bg-background p-4 transition-colors hover:border-border focus-visible:outline-2 focus-visible:outline-ring ${
        lead ? "md:p-6" : ""
      }`}
    >
      {registry.sponsored && (
        <span className="absolute top-0 right-0 type-label text-muted-foreground bg-secondary border-b border-l border-border-subtle px-1.5 py-0.5">
          Affiliate
        </span>
      )}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <Avatar className={lead ? "size-7" : "size-5"}>
            <AvatarImage src={registry.avatar} alt="" />
            <AvatarFallback className="bg-secondary text-muted-foreground text-[10px]">
              {registry.name.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <span
            className={`font-semibold tracking-tight group-hover:underline underline-offset-4 ${
              lead ? "text-lg md:text-xl" : "text-sm"
            }`}
          >
            {registry.name}
          </span>
        </div>
        <p
          className={`text-muted-foreground ${
            lead ? "text-sm line-clamp-3" : "text-xs line-clamp-2"
          }`}
        >
          {registry.description}
        </p>
        {/* Mono marks it as metadata; uppercase made a sentence unreadable at
            this size, and the shelf that is curated by hand writes sentences
            here. */}
        {registry.evidence && (
          <code className="mt-1 type-meta text-muted-foreground">
            {registry.evidence}
          </code>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <ProChips registry={registry} />
        <MetaRow registry={registry} />
      </div>
    </Link>
  )
}

// ---------------------------------------------------------------------------
// The settled layout — stack: editorial full-width sections, sticky header
// beside a lead-first card grid.
// ---------------------------------------------------------------------------

export function StackSections({ collections }: { collections: Collection[] }) {
  return (
    <div className="flex flex-col">
      {collections.map((collection) => (
        <section
          key={collection.slug}
          aria-label={collection.title}
          className="border-t border-border-subtle py-12"
        >
          <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] gap-8">
            {/* Clears the search bar, which sticks above it on the home. */}
            <div className="md:sticky md:top-[calc(var(--sticky-search-h)_+_1.5rem)] self-start">
              <CollectionHeader collection={collection} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* The first slot carries most of the position effect — give it
                  the visual weight to match, and let 5 members fill the grid. */}
              {collection.registries.map((registry, index) => (
                <div
                  key={registry.href}
                  className={index === 0 ? "sm:col-span-2" : undefined}
                >
                  <RegistryCard registry={registry} lead={index === 0} />
                </div>
              ))}
            </div>
          </div>
        </section>
      ))}
    </div>
  )
}
