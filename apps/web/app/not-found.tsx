import type { Metadata } from "next"
import Link from "next/link"
import { NotFoundLoader } from "@/components/not-found-loader"

export const metadata: Metadata = { title: "Page not found" }

export default function NotFound() {
  return (
    <NotFoundLoader>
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
