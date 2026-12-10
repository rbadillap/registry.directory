import { requireCan } from "@/lib/auth"
import { asUser } from "@/lib/auth/db"
import { readSave, saveDesign, SaveRefused } from "@/lib/brand/save"
import { json, readJson, RequestError, teamRoute } from "@/lib/dashboard/api"
import { loadBrand, toRef } from "@/lib/dashboard/team"

export const GET = teamRoute(async (_request, { team }) => json({ brand: await loadBrand(team) }))

// Saves the team's brand. Saving records no event.
export const PUT = teamRoute(async (request, { team, userId }) => {
  await requireCan("presets:write", toRef(team))

  const { designMd, darkParams, darkOverrides } = await readJson(request)
  if (typeof designMd !== "string") throw new RequestError(400, "designMd has to be text.")

  try {
    const brand = readSave({ designMd, darkParams, darkOverrides })
    const saved = await asUser(userId, (db) => saveDesign(db, { teamId: team.id, userId }, brand))
    return json({ brand: saved })
  } catch (error) {
    if (error instanceof SaveRefused) throw new RequestError(error.status, error.message)
    throw error
  }
})
