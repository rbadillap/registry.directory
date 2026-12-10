import { checkDesign } from "@/lib/brand/check-design"
import { checkEvent } from "@/lib/brand/check-event"
import { json, readJson, RequestError, teamRoute, track } from "@/lib/dashboard/api"

// Checks a DESIGN.md without storing it. Each check records exactly one event,
// except a check of our unchanged sample, which records none.
export const POST = teamRoute(async (request, context) => {
  const { designMd } = await readJson(request)
  if (typeof designMd !== "string") throw new RequestError(400, "designMd has to be text.")

  const result = checkDesign(designMd)
  const event = checkEvent(designMd, result)
  if (event) track(context, event.name, event.props)
  return json(result)
})
