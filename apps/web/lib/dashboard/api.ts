import "server-only"
import { after, NextResponse } from "next/server"
import { createFeedback, type Props } from "@workspace/feedback"
import { AccessDenied, dashboardEnabled } from "@/lib/auth"
import { asUser } from "@/lib/auth/db"
import { readBodyWithLimit } from "@/lib/body-limit"
import { writeEvent, type Team } from "@/lib/brand/store"
import { logFailure, report } from "@workspace/organizations/report"
import { queryError } from "@/lib/query-error"
import { currentUserId, loadTeam } from "./team"

// The shared front door of the Dashboard's API: the flag, who's asking, their
// team, and one shape for every error.

export interface TeamRequest {
  team: Team
  userId: string
}

// Private answers never sit in a shared cache.
const HEADERS = { "Cache-Control": "private, no-store" }

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: HEADERS })
}

/** Answers with this status and a message that's safe to show a person. */
export class RequestError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

type Context = { params: Promise<{ handle: string }> }

/** A route for members of the team in the URL. Anyone else gets a 404. */
export function teamRoute(handler: (request: Request, context: TeamRequest) => Promise<NextResponse>) {
  return async (request: Request, { params }: Context): Promise<NextResponse> => {
    if (!dashboardEnabled()) return json({ message: "Not found." }, 404)
    try {
      const userId = await currentUserId()
      if (!userId) return json({ message: "Sign in to continue." }, 401)
      const team = await loadTeam((await params).handle)
      if (!team) return json({ message: "Not found." }, 404)
      return await handler(request, { team, userId })
    } catch (error) {
      if (error instanceof AccessDenied) return json(error.toJSON(), error.status)
      if (error instanceof RequestError) return json({ message: error.message }, error.status)
      report(logFailure, "dashboard api: a request failed", queryError(error))
      return json({ message: "Something went wrong on our side. Try again." }, 500)
    }
  }
}

// A DESIGN.md at its limit, with room for JSON to escape its quotes and lines.
const MAX_BODY_BYTES = 1024 * 1024

/**
 * The JSON body, within the limit. Requiring JSON's content type also means
 * another site can't send this request from a form.
 */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    throw new RequestError(415, "Send the request as JSON.")
  }
  const raw = await readBodyWithLimit(request, MAX_BODY_BYTES)
  if (raw === null) throw new RequestError(413, "This is over the size limit. A DESIGN.md can be up to 256 KB.")
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw new RequestError(400, "The request isn't valid JSON.")
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new RequestError(400, "The request has to be a JSON object.")
  }
  return body as Record<string, unknown>
}

/**
 * Records an event after responding, so it never makes the person wait. The
 * person's id only opens their transaction: what's stored is the team.
 * `subject` is what it happened to, from a fixed list of ours, never a person.
 */
export function track({ team, userId }: TeamRequest, name: string, props?: Props, subject?: string): void {
  const feedback = createFeedback({
    store: { write: (event) => asUser(userId, (db) => writeEvent(db, event)) },
    // The message is one of our fixed texts; the error only gives its listed code.
    log: (message, error) => report(logFailure, message, queryError(error)),
  })
  after(() => feedback.track(name, { teamId: team.id, props, subject }))
}
