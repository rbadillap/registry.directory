import "server-only"
import { notFound, redirect } from "next/navigation"
import { dashboardEnabled } from "@/lib/auth"
import type { Team } from "@/lib/brand/store"
import { currentUserId, loadTeam } from "./team"

/**
 * The team a page is about. Sends someone who isn't signed in to sign in and
 * back, and answers 404 for a team they can't see. Every page calls this
 * itself: a layout doesn't protect the pages inside it.
 */
export async function requireTeam(handle: string, path = ""): Promise<Team> {
  if (!dashboardEnabled()) notFound()
  if (!(await currentUserId())) {
    const returnTo = `/dashboard/${encodeURIComponent(handle)}${path}`
    redirect(`/api/auth/login?returnTo=${encodeURIComponent(returnTo)}`)
  }
  return (await loadTeam(handle)) ?? notFound()
}
