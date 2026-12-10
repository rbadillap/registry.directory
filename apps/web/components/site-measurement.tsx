"use client"

import { usePathname } from "next/navigation"
import { Analytics } from "@vercel/analytics/next"
import { SpeedInsights } from "@vercel/speed-insights/next"
import { dropDashboard, isDashboard } from "@/lib/measurement"

/** Vercel Analytics and Speed Insights everywhere but the Dashboard. */
export function SiteMeasurement() {
  const pathname = usePathname()
  if (isDashboard(pathname ?? "/dashboard")) return null
  return (
    <>
      <Analytics beforeSend={dropDashboard} />
      <SpeedInsights beforeSend={dropDashboard} />
    </>
  )
}
