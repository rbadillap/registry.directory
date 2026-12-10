import { notFound, redirect } from "next/navigation"
import { dashboardEnabled } from "@/lib/auth"
import { firstTeam } from "@/lib/dashboard/team"

// The short address: straight to the person's team, or to sign-in and back.
export default async function DashboardPage() {
  // A layout can't stop its page from running, so the flag is checked here too.
  if (!dashboardEnabled()) notFound()
  const team = await firstTeam()
  redirect(team ? `/dashboard/${team.handle}` : "/api/auth/login?returnTo=/dashboard")
}
