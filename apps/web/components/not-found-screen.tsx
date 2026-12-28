"use client"

import { useEffect, useState, type ReactNode } from "react"
import Form from "next/form"
import Link from "next/link"
import { Button } from "@workspace/ui/components/button"
import { CollectionTiles } from "@/components/collections/collection-tiles"
import { SearchBar } from "@/components/search-bar"
import { SiteFooter } from "@/components/site-footer"
import type { ComponentCollectionSummary } from "@/lib/component-collections-data"

// For many people this is the first page they see: an old link, or one from a
// search engine. It says where they are and lets them start from here.
export function NotFoundScreen({ children }: { children: ReactNode }) {
  const [query, setQuery] = useState("")
  const [collections, setCollections] = useState<ComponentCollectionSummary[]>([])

  useEffect(() => {
    const controller = new AbortController()
    fetch("/collections.json", { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : []))
      .then(setCollections)
      // The search and the way home are enough without them.
      .catch(() => {})
    return () => controller.abort()
  }, [])

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-16 md:py-24">
        <Link
          href="/"
          className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"
        >
          &larr; Back to directory
        </Link>

        <header className="mt-8 mb-8 flex flex-col gap-2">
          <h1 className="type-section text-balance">This page doesn&apos;t exist</h1>
          <p className="max-w-xl text-sm text-muted-foreground text-pretty">
            registry.directory is where you find shadcn components, blocks and
            themes from many authors, in one place.
          </p>
        </header>

        {/* The results live on the home; the form takes the search there. */}
        <Form action="/" role="search" className="flex items-stretch gap-2 sm:gap-3">
          <SearchBar
            large
            name="q"
            value={query}
            onChange={setQuery}
            placeholder="Search components"
            className="min-w-0 flex-1"
          />
          <Button type="submit" className="h-auto rounded-none px-4 sm:px-5">
            Search
          </Button>
        </Form>

        {collections.length > 0 && (
          <section aria-labelledby="collections" className="mt-12">
            <h2 id="collections" className="mb-6 type-section text-balance">
              Start from what you need
            </h2>
            <CollectionTiles collections={collections} />
          </section>
        )}
      </main>

      {children}
      <SiteFooter />
    </div>
  )
}
