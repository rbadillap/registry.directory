"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Activity,
  Boxes,
  LayoutDashboard,
  LogOut,
  Palette,
  Plug,
  ScrollText,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@workspace/ui/components/sidebar"
import type { SectionKey, SectionView } from "@/lib/dashboard/sections"
import { WantButton } from "./want-button"

const ICONS: Record<SectionKey, LucideIcon> = {
  overview: LayoutDashboard,
  brand: Palette,
  items: Boxes,
  "agent-rules": ScrollText,
  connect: Plug,
  activity: Activity,
  members: Users,
  settings: Settings,
}

/**
 * The sections the server says this person sees, in order. Built ones are
 * links; the rest sit apart under Coming next. Hiding is only a hint: every
 * page and action checks again on the server.
 */
export function DashboardSidebar({ handle, sections }: { handle: string; sections: SectionView[] }) {
  const pathname = usePathname()
  const { setOpenMobile } = useSidebar()
  const built = sections.filter((section) => section.built && section.href)
  const next = sections.filter((section) => !section.built)

  return (
    <Sidebar>
      <SidebarHeader className="gap-0.5 px-4 pt-4">
        <Link
          href="/"
          className="type-label w-fit rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          registry.directory
        </Link>
        <span className="truncate text-sm font-semibold">{handle}</span>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Dashboard">
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {built.map(({ key, href, label }) => {
                  const Icon = ICONS[key]
                  const current = pathname === href
                  return (
                    <SidebarMenuItem key={key}>
                      <SidebarMenuButton asChild isActive={current} className="h-10 md:h-9">
                        <Link
                          href={href!}
                          aria-current={current ? "page" : undefined}
                          onClick={() => setOpenMobile(false)}
                        >
                          <Icon aria-hidden="true" />
                          <span>{label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </nav>
        {/* Not navigation: these have no page yet. */}
        {next.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel id="coming-next">Coming next</SidebarGroupLabel>
            <SidebarGroupContent>
              <ul aria-labelledby="coming-next" className="grid gap-1">
                {next.map(({ key, label }) => {
                  const Icon = ICONS[key]
                  return (
                    <li key={key} className="flex min-h-10 items-center justify-between gap-2 px-2 md:min-h-9">
                      <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                        <Icon aria-hidden="true" className="size-4 shrink-0 opacity-60" />
                        <span className="truncate">{label}</span>
                      </span>
                      <WantButton handle={handle} section={key} from="sidebar" label={label} className="shrink-0" />
                    </li>
                  )
                })}
              </ul>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild className="h-10 text-muted-foreground md:h-9">
              {/* Not a Link: signing out is a full request, never prefetched. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/api/auth/logout">
                <LogOut aria-hidden="true" />
                <span>Sign out</span>
              </a>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
