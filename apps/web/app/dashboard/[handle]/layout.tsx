import Link from "next/link"
import { DashboardSidebar } from "@/components/dashboard/dashboard-sidebar"
import { ThemeToggle } from "@/components/theme-toggle"
import { requireTeam } from "@/lib/dashboard/page"
import { currentUserId, teamSections } from "@/lib/dashboard/team"
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@workspace/ui/components/sidebar"

export default async function TeamLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ handle: string }>
}) {
  // Only the page knows its full address, so it's the one that sends someone
  // to sign in and back.
  if (!(await currentUserId())) return children
  const team = await requireTeam((await params).handle)
  const sections = await teamSections(team)

  return (
    <SidebarProvider>
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-foreground focus:px-3 focus:py-2 focus:text-sm focus:text-background"
      >
        Skip to content
      </a>
      <DashboardSidebar handle={team.handle} sections={sections} />
      <SidebarInset id="content" tabIndex={-1} className="min-w-0 outline-none">
        <header className="flex h-14 shrink-0 items-center justify-between px-4 md:px-6">
          <SidebarTrigger className="-ml-2 size-10 text-muted-foreground" />
          <ThemeToggle />
        </header>
        <div className="mx-auto w-full max-w-6xl flex-1 px-4 pt-2 pb-16 md:px-6">{children}</div>
        <footer className="mx-auto w-full max-w-6xl border-t px-4 py-4 text-xs text-muted-foreground md:px-6">
          <Link
            href="/about/licenses"
            className="rounded-sm underline-offset-3 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Licenses
          </Link>
        </footer>
      </SidebarInset>
    </SidebarProvider>
  )
}
