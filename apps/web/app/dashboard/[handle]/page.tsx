import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { Palette } from "@/components/dashboard/brand/palette"
import { WantButton } from "@/components/dashboard/want-button"
import { requireTeam } from "@/lib/dashboard/page"
import type { SectionView } from "@/lib/dashboard/sections"
import { loadBrand, teamSections } from "@/lib/dashboard/team"

export const metadata: Metadata = { title: "Overview" }

const FOCUS =
  "outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"

// One block per section the person sees. A built section's block is solid
// once it's set up, and dashed with its quick action until then; without
// the permission to act, it says who to ask instead. Sections that aren't
// built sit apart under Coming next.
export default async function OverviewPage({ params }: { params: Promise<{ handle: string }> }) {
  const team = await requireTeam((await params).handle)
  const [brand, sections] = await Promise.all([loadBrand(team), teamSections(team)])
  const brandSection = sections.find((section) => section.key === "brand")
  const next = sections.filter((section) => !section.built)

  return (
    <>
      <h1 className="type-section text-balance">What do you need today?</h1>

      {brandSection && (
        <div className="mt-6 grid max-w-xl gap-4">
          {brand ? (
            <Link
              href={brandSection.href!}
              className={`group block overflow-hidden rounded-xl border bg-card transition-colors hover:border-foreground/30 ${FOCUS}`}
            >
              <Palette colors={brand.theme.colors} className="h-16" />
              <span className="flex items-center justify-between gap-4 p-5">
                <span className="grid gap-1">
                  <span className="type-title">{brand.name}</span>
                  <span className="text-sm text-pretty text-muted-foreground">{brandSection.line}</span>
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="size-5 shrink-0 text-muted-foreground transition-transform motion-safe:group-hover:translate-x-1"
                />
              </span>
            </Link>
          ) : brandSection.canAct ? (
            <Link
              href={brandSection.href!}
              className={`group flex items-center justify-between gap-4 rounded-xl border border-dashed p-5 transition-colors hover:border-foreground/40 ${FOCUS}`}
            >
              <span className="grid gap-1">
                <span className="type-title">{brandSection.phrase}</span>
                <span className="text-sm text-pretty text-muted-foreground">
                  Create your brand and see it on real components, in light and dark.
                </span>
                <span className="mt-2 text-sm font-medium">Create your brand</span>
              </span>
              <ArrowRight
                aria-hidden="true"
                className="size-5 shrink-0 text-muted-foreground transition-transform motion-safe:group-hover:translate-x-1"
              />
            </Link>
          ) : (
            <div className="grid gap-1 rounded-xl border border-dashed p-5">
              <span className="type-title">{brandSection.phrase}</span>
              <span className="text-sm text-pretty text-muted-foreground">
                Your team&rsquo;s brand isn&rsquo;t set up yet. Ask an Owner of {team.handle}.
              </span>
            </div>
          )}
        </div>
      )}

      {next.length > 0 && (
        <section aria-labelledby="coming-next-title" className="mt-12">
          <h2 id="coming-next-title" className="type-label text-muted-foreground">
            Coming next
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {next.map((section) => (
              <ComingNext key={section.key} handle={team.handle} section={section} />
            ))}
          </ul>
        </section>
      )}
    </>
  )
}

function ComingNext({ handle, section }: { handle: string; section: SectionView }) {
  return (
    <li className="flex flex-col justify-between gap-4 rounded-xl border border-dashed bg-muted/30 p-5 text-muted-foreground">
      <span className="grid gap-1">
        <span className="type-label">{section.label}</span>
        {section.phrase && <span className="type-title text-foreground/70">{section.phrase}</span>}
        <span className="text-sm text-pretty">{section.line}</span>
      </span>
      <WantButton handle={handle} section={section.key} from="overview" label={section.label} className="self-start" />
    </li>
  )
}
