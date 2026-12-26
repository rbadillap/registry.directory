import Link from "next/link"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar"
import type { ComponentCollectionSummary } from "@/lib/component-collections-data"

// The way into each component collection, on the home and on /collections.
// The first tile takes the row, as the first card of every collection does.
export function CollectionTiles({
  collections,
  headingLevel: Heading = "h3",
}: {
  collections: ComponentCollectionSummary[]
  headingLevel?: "h2" | "h3"
}) {
  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {collections.map((collection, index) => {
        const lead = index === 0
        return (
          <li key={collection.slug} className={lead ? "sm:col-span-2" : undefined}>
            {/* No prefetch: the home would ask for every collection each time
                someone scrolls past, to open one of them at most. */}
            <Link
              href={`/collections/${collection.slug}`}
              prefetch={false}
              className={`group flex h-full flex-col justify-between gap-6 border border-border-subtle bg-background p-4 transition-colors hover:border-border focus-visible:outline-2 focus-visible:outline-ring ${
                lead ? "md:p-6" : ""
              }`}
            >
              <div className="flex flex-col gap-1.5">
                <Heading
                  className={`font-semibold tracking-tight group-hover:underline underline-offset-4 ${
                    lead ? "text-lg md:text-xl" : "text-sm"
                  }`}
                >
                  {collection.title}
                </Heading>
                <p
                  className={`text-muted-foreground text-pretty ${lead ? "text-sm" : "text-xs"}`}
                >
                  {collection.standfirst}
                </p>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="type-meta text-muted-foreground tabular-nums">
                  {collection.registries} registries
                </span>
                <span className="flex -space-x-1.5" aria-hidden="true">
                  {collection.avatars.map((avatar) => (
                    <Avatar key={avatar} className="size-5 ring-2 ring-background">
                      <AvatarImage src={avatar} alt="" />
                      <AvatarFallback className="bg-secondary" />
                    </Avatar>
                  ))}
                </span>
              </div>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
