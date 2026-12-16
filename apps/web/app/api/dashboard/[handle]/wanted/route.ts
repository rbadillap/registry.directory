import { json, readJson, RequestError, teamRoute, track } from "@/lib/dashboard/api"
import { isWantable, WANT_FROM, type WantFrom } from "@/lib/dashboard/sections"
import { teamSections } from "@/lib/dashboard/team"

// "I want this" on a section that isn't built yet. Any member can say it, for
// a section they see: the same permissions that show the block decide it. It
// records one feature_wanted event for the team the server checked, with the
// section and where the click came from, and nothing about the person. The
// answer doesn't wait for the record, and a failed record doesn't change it.
export const POST = teamRoute(async (request, context) => {
  const { section, from } = await readJson(request)
  if (!isWantable(section) || !(await teamSections(context.team)).some((s) => s.key === section && !s.built)) {
    throw new RequestError(400, "That isn't a section you can ask for.")
  }
  if (!(WANT_FROM as readonly unknown[]).includes(from)) throw new RequestError(400, "That isn't a place to ask from.")

  track(context, "feature_wanted", { from: from as WantFrom }, section)
  return json({ message: "Noted. Thanks." })
})
