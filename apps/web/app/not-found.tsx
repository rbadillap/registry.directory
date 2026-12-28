import type { Metadata } from "next"
import Link from "next/link"
import { NotFoundLoader } from "@/components/not-found-loader"

export const metadata: Metadata = { title: "Page not found" }

// One page for every address that leads nowhere, whether it named a registry,
// a component or something else: the address alone doesn't say which it was.
export default function NotFound() {
  return (
    <NotFoundLoader>
      {/* Written here and not in the screen, so they travel in the response
          itself: a crawler that lands on a dead path and runs no JavaScript
          still leaves knowing where the site's real surfaces are. */}
      <nav
        aria-label="For agents"
        className="mb-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 text-[11px] font-mono text-muted-foreground [&_a]:transition-colors [&_a:hover]:text-foreground"
      >
        <span>for agents:</span>
        <Link href="/docs">docs</Link>
        <a href="/llms.txt">llms.txt</a>
        <a href="/directory.json">directory.json</a>
        <a href="/sitemap.xml">sitemap.xml</a>
      </nav>
    </NotFoundLoader>
  )
}
