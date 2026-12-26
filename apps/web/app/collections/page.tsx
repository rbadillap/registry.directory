import type { Metadata } from "next"
import Link from "next/link"
import { CollectionTiles } from "@/components/collections/collection-tiles"
import { JsonLd } from "@/components/json-ld"
import { SiteFooter } from "@/components/site-footer"
import { COLLECTIONS_LINE } from "@/lib/component-collections"
import { loadComponentCollectionSummaries } from "@/lib/component-collections-data"
import { SITE_URL } from "@/lib/seo"
import { buildBreadcrumbSchema } from "@/lib/structured-data"

export const dynamic = "force-static"

const DESCRIPTION =
  "Dashboards, kanban boards, data tables and more: one component from each shadcn registry that has it, side by side."

export const metadata: Metadata = {
  title: "Component collections",
  description: DESCRIPTION,
  alternates: { canonical: `${SITE_URL}/collections` },
  openGraph: {
    title: "Component collections",
    description: DESCRIPTION,
    url: `${SITE_URL}/collections`,
    type: "website",
  },
}

export default async function CollectionsPage() {
  const collections = await loadComponentCollectionSummaries()

  return (
    <div className="min-h-screen bg-background text-foreground">
      <JsonLd data={buildBreadcrumbSchema([{ name: "Collections", path: "/collections" }])} />
      <main className="mx-auto w-full max-w-7xl px-4 py-16 md:py-24">
        <Link
          href="/"
          className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"
        >
          &larr; Back to directory
        </Link>
        <header className="mt-8 mb-10 flex flex-col gap-2">
          <h1 className="type-section text-balance">Component collections</h1>
          <p className="max-w-xl text-sm text-muted-foreground text-pretty">
            {COLLECTIONS_LINE} Each page puts one component from every registry
            that has it side by side.
          </p>
        </header>
        <CollectionTiles collections={collections} headingLevel="h2" />
      </main>
      <SiteFooter />
    </div>
  )
}
