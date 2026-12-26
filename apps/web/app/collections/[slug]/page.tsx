import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ComponentCard } from "@/components/collections/component-card"
import { JsonLd } from "@/components/json-ld"
import { SiteFooter } from "@/components/site-footer"
import type { ComponentCollection } from "@/lib/component-collections"
import { loadComponentCollections } from "@/lib/component-collections-data"
import { SITE_URL } from "@/lib/seo"
import {
  buildBreadcrumbSchema,
  buildComponentCollectionSchema,
} from "@/lib/structured-data"

// Every page is written at build time, from files that only change with a
// deployment. An unknown slug is a 404 without running anything.
export const dynamic = "force-static"
export const dynamicParams = false

export async function generateStaticParams() {
  const collections = await loadComponentCollections()
  return collections.map(({ slug }) => ({ slug }))
}

async function findCollection(slug: string): Promise<ComponentCollection | undefined> {
  const collections = await loadComponentCollections()
  return collections.find((collection) => collection.slug === slug)
}

interface PageProps {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const collection = await findCollection(slug)
  if (!collection) return {}

  const title = `shadcn ${collection.plural} from ${collection.cards.length} registries`
  const description = `${collection.standfirst} Compare one from each of ${collection.cards.length} shadcn registries, preview it on its author's site and copy the install command.`
  const url = `${SITE_URL}/collections/${collection.slug}`
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  }
}

export default async function CollectionPage({ params }: PageProps) {
  const { slug } = await params
  const collections = await loadComponentCollections()
  const collection = collections.find((c) => c.slug === slug)
  if (!collection) notFound()

  const path = `/collections/${collection.slug}`
  const others = collections.filter((c) => c.slug !== collection.slug)

  return (
    <div className="min-h-screen bg-background text-foreground">
      <JsonLd
        data={[
          buildBreadcrumbSchema([
            { name: "Collections", path: "/collections" },
            { name: collection.title, path },
          ]),
          buildComponentCollectionSchema({ collection, path }),
        ]}
      />
      <main className="mx-auto w-full max-w-7xl px-4 py-16 md:py-24">
        <Link
          href="/collections"
          className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"
        >
          &larr; All collections
        </Link>

        <header className="mt-8 mb-10 flex flex-col gap-2">
          <h1 className="type-section text-balance">{collection.title}</h1>
          <p className="max-w-xl text-sm text-muted-foreground text-pretty">
            {collection.standfirst}
          </p>
          {/* The criterion, where the cards it explains can be seen. */}
          <p className="max-w-xl text-sm text-muted-foreground text-pretty">
            {collection.cards.length} registries have one. Each shows a single
            component, ordered by the registry&apos;s GitHub stars.
          </p>
        </header>

        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {collection.cards.map((card, index) => (
            <ComponentCard
              key={card.href}
              card={card}
              position={index + 1}
              query={collection.query}
            />
          ))}
        </ul>

        <section
          aria-labelledby="how-this-list-is-made"
          className="mt-16 grid grid-cols-1 gap-8 border-t border-border-subtle pt-12 md:grid-cols-[300px_1fr]"
        >
          <h2 id="how-this-list-is-made" className="type-title">
            How this list is made
          </h2>
          <div className="flex max-w-xl flex-col gap-4 text-sm text-muted-foreground text-pretty">
            <p>
              A component is here when its author names it as one of these.
              Parts of one, icons, loading states and items the author no longer
              serves stay out: {collection.total} components qualify.
            </p>
            <p>
              Each registry shows a free one, if it has any, then the one with a
              live preview, then the one with the plainest name. The rest are a
              search away on its card.
            </p>
            <p>
              Registries without a public repository come last, by name. An{" "}
              <Link
                href="/disclosure"
                className="text-foreground underline underline-offset-2 hover:text-muted-foreground transition-colors"
              >
                affiliate
              </Link>{" "}
              registry is marked and gets no better place.
            </p>
          </div>
        </section>

        {others.length > 0 && (
          <nav
            aria-label="Other collections"
            className="mt-12 grid grid-cols-1 gap-8 border-t border-border-subtle pt-12 md:grid-cols-[300px_1fr]"
          >
            <h2 className="type-title">Other collections</h2>
            <ul className="flex flex-wrap gap-x-6 gap-y-3 text-sm">
              {others.map((other) => (
                <li key={other.slug}>
                  <Link
                    href={`/collections/${other.slug}`}
                    prefetch={false}
                    className="underline underline-offset-4 decoration-border hover:decoration-foreground transition-colors"
                  >
                    {other.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </main>
      <SiteFooter />
    </div>
  )
}
