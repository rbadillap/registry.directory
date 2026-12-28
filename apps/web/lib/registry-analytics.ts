import { track } from "@vercel/analytics/server"
import { ourFailure } from "./failures"

// Events for /r, the address the shadcn CLI and agents use. No page runs
// there, so the server sends them. The site's own events are in analytics.ts.
//
// - r.search.performed: sent by the route, which knows the result count.
//   Searches skip the CDN so that the route sees every one.
// - r.item.requested, r.catalog.requested: sent by middleware.ts, which runs
//   ahead of the CDN and so sees the requests the cache answers.
//
// An item request is the closest thing to an install that reaches us, but
// `shadcn view` and the MCP server's previews ask for the same address.
export interface REventProperties {
  "r.search.performed": {
    search_query: string
    results_count: number
    program: string
    paging: string
  }
  "r.item.requested": { item: string; registry: string | null; program: string }
  "r.catalog.requested": { program: string }
}

/** Never throws: a request must not fail because it could not be counted. */
export async function trackRegistryEvent<E extends keyof REventProperties>(
  request: Request,
  event: E,
  properties: REventProperties[E]
): Promise<void> {
  try {
    await track(event, properties, {
      headers: {
        // Web Analytics leaves out events whose user agent is a known bot.
        // Here the program is what we count, and `program` names it, so the
        // event carries the name of the server that sends it.
        "user-agent": "registry.directory",
        // Web Analytics turns the address into its visitor count, a hash that
        // changes every day, and doesn't keep it. Same as on the site.
        "x-forwarded-for": request.headers.get("x-forwarded-for") ?? "",
        cookie: "",
        // Where the event is sent when the platform doesn't say.
        referer: request.url,
      },
    })
  } catch (error) {
    ourFailure(`analytics: could not count ${event}`, error)
  }
}
