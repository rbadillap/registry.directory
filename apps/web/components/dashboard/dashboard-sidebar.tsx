"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { LayoutDashboard, LogOut, Palette } from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@workspace/ui/components/sidebar"

export function DashboardSidebar({ handle }: { handle: string }) {
  const pathname = usePathname()
  const { setOpenMobile } = useSidebar()
  const home = `/dashboard/${handle}`
  const items = [
    { href: home, label: "Overview", icon: LayoutDashboard },
    { href: `${home}/brand`, label: "Brand", icon: Palette },
  ]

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
        <SidebarGroup>
          <SidebarGroupContent>
            <nav aria-label="Dashboard">
              <SidebarMenu>
                {items.map(({ href, label, icon: Icon }) => {
                  const current = pathname === href
                  return (
                    <SidebarMenuItem key={href}>
                      <SidebarMenuButton asChild isActive={current} className="h-10 md:h-9">
                        <Link
                          href={href}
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
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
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
