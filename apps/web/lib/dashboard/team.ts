import "server-only"
import { cache } from "react"
import { asUser } from "@/lib/auth/db"
import { can, getIdentity, permissionsIn } from "@/lib/auth"
import { checkDesign } from "@/lib/brand/check-design"
import { findTeam, getBrand, listTeams, type Team } from "@/lib/brand/store"
import type { SavedBrand } from "@/lib/brand/types"
import { visibleSections, type SectionView } from "./sections"

// What the Dashboard's pages and its API both read, so every face answers the
// same way. Components never query the database themselves.

/** The signed-in person's id, or null. Null for everyone while the flag is off. */
export async function currentUserId(): Promise<string | null> {
  const identity = await getIdentity()
  return identity?.kind === "user" ? identity.userId : null
}

/** The person's first team, or null when nobody is signed in. */
export async function firstTeam(): Promise<Team | null> {
  const userId = await currentUserId()
  if (!userId) return null
  const [team] = await asUser(userId, listTeams)
  return team ?? null
}

/**
 * The team with this handle, or null. A team the person doesn't belong to and
 * a team that doesn't exist are the same answer, so callers reply 404 to both.
 *
 * Membership opens the team, never a permission: roles are data, and a role
 * without some permission must not lock its members out of their own team.
 * The database decides it, because findTeam runs as the person under the
 * teams policy, which only shows teams they belong to.
 */
export const loadTeam = cache(async (handle: string): Promise<Team | null> => {
  const userId = await currentUserId()
  if (!userId) return null
  return asUser(userId, (db) => findTeam(db, handle))
})

export function toRef(team: Team) {
  return { teamId: team.id, handle: team.handle }
}

export async function loadBrand(team: Team): Promise<SavedBrand | null> {
  const userId = await currentUserId()
  if (!userId) return null
  const brand = await asUser(userId, (db) => getBrand(db, team.id))
  if (!brand) return null
  const check = checkDesign(brand.designMd)
  return { ...brand, name: check.status === "checked" ? check.name : "Your brand" }
}

/**
 * The sections the person sees in this team, for the sidebar and the
 * Overview, from one read of their permissions. Only for showing: each page
 * and action checks again.
 */
export const teamSections = cache(async (team: Team): Promise<SectionView[]> => {
  return visibleSections(team.handle, await permissionsIn(toRef(team)))
})

/** Whether the person can save the team's brand. */
export function canEditBrand(team: Team): Promise<boolean> {
  return can("presets:write", toRef(team))
}
