"use client"

import { useEffect, useRef } from "react"
import { ArrowUpRight } from "lucide-react"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar"
import { cn } from "@workspace/ui/lib/utils"
import { AffiliateTag } from "@/components/affiliate-tag"
import { useAnalytics } from "@/hooks/use-analytics"
import type { ShownCapture } from "@/lib/home-captures"
import { GROUP_LABELS } from "@/lib/item-availability"

// What the first registries of a collection look like, in place of its
// drawing. The picture belongs to the tile, which opens the collection; the
// name under it opens the component on its author's site.
export function CollectionCaptures({
  captures,
  onBroken,
}: {
  captures: ShownCapture[]
  /** A picture that didn't load: the tile goes back to its drawing. */
  onBroken: () => void
}) {
  const { trackDemoClicked } = useAnalytics()
  const row = useRef<HTMLUListElement>(null)

  // One that failed before React was listening says so by having no size.
  useEffect(() => {
    const images = row.current?.querySelectorAll("img[data-capture]") ?? []
    for (const image of images as Iterable<HTMLImageElement>) {
      if (image.offsetParent && image.complete && image.naturalWidth === 0) onBroken()
    }
  }, [onBroken])

  return (
    <ul ref={row} className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 sm:gap-4">
      {captures.map((capture) => (
        <li
          key={capture.registry}
          className="flex min-w-0 flex-col gap-2.5 first:col-span-2 sm:first:col-span-1"
        >
          <div className="aspect-[3/2] overflow-hidden border border-border-subtle bg-secondary">
            {(["light", "dark"] as const).map((theme) => (
              // Not next/image: it would keep a copy of a picture whose author
              // asks to link it. Lazy, so the theme that is hidden never loads.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={theme}
                data-capture=""
                src={capture[theme]}
                alt={`Dashboard from ${capture.registry}`}
                width={720}
                height={480}
                loading="lazy"
                decoding="async"
                onError={onBroken}
                className={cn(
                  "size-full object-cover object-top",
                  theme === "light" ? "dark:hidden" : "hidden dark:block"
                )}
              />
            ))}
          </div>
          <div className="flex min-w-0 items-center gap-2 type-meta">
            <Avatar className="size-4 shrink-0">
              {capture.avatar && <AvatarImage src={capture.avatar} alt="" />}
              <AvatarFallback className="bg-secondary text-muted-foreground text-[10px]">
                {capture.registry.charAt(0).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            {/* The two rels are described in lib/demo-link.ts. */}
            <a
              href={capture.href}
              target="_blank"
              rel={capture.sponsored ? "sponsored noopener" : "nofollow ugc noopener"}
              onClick={() => trackDemoClicked({ surface: "home", registry: capture.registry })}
              className="relative z-10 -my-2 inline-flex min-w-0 items-center gap-0.5 py-2 text-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="truncate">{capture.registry}</span>
              <ArrowUpRight className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="sr-only"> dashboard, opens in a new tab</span>
            </a>
            {capture.premium && (
              <span className="shrink-0 text-muted-foreground">{GROUP_LABELS.closed}</span>
            )}
            {capture.sponsored && <AffiliateTag className="ml-auto" />}
          </div>
        </li>
      ))}
    </ul>
  )
}
