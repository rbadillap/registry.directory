import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Palette } from "@/components/dashboard/brand/palette"
import { requireTeam } from "@/lib/dashboard/page"
import { loadBrand } from "@/lib/dashboard/team"

export const metadata: Metadata = { title: "Overview" }

export default async function OverviewPage({ params }: { params: Promise<{ handle: string }> }) {
  const team = await requireTeam((await params).handle)
  const brand = await loadBrand(team)

  return (
    <>
      <h1 className="type-section text-balance">What do you need today?</h1>
      <Link
        href={`/dashboard/${team.handle}/brand`}
        className="group mt-6 block max-w-xl overflow-hidden rounded-xl border bg-card outline-none transition-colors hover:border-foreground/30 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {brand && <Palette colors={brand.theme.colors} className="h-16" />}
        <span className="flex items-center justify-between gap-4 p-5">
          <span className="grid gap-1">
            <span className="type-title">{brand ? brand.name : "This is our look"}</span>
            <span className="text-sm text-pretty text-muted-foreground">
              {brand
                ? "Your brand, in light and dark."
                : "Create your brand and see it on real components, in light and dark."}
            </span>
          </span>
          <ArrowRight
            aria-hidden="true"
            className="size-5 shrink-0 text-muted-foreground transition-transform motion-safe:group-hover:translate-x-1"
          />
        </span>
      </Link>
    </>
  )
}
