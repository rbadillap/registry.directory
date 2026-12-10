import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { dashboardEnabled } from "@/lib/auth"

export const metadata: Metadata = {
  title: "Dashboard",
  robots: { index: false, follow: false },
  alternates: { canonical: null },
}

// Every page depends on who's signed in, so none is ever built ahead of time.
export const dynamic = "force-dynamic"

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!dashboardEnabled()) notFound()
  return <div className="whitespace-normal">{children}</div>
}
