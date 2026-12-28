import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server"
import { trackRegistryEvent } from "@/lib/registry-analytics"
import { shouldCountItemRequest, itemOrCatalog, programName } from "@/lib/registry-requests"

// Counts what programs ask /r for. The CDN answers most of those requests
// without running the route, and middleware runs before the CDN. It never
// changes the answer, and records without making the caller wait.
export function middleware(request: NextRequest, event: NextFetchEvent) {
  const asked = request.method === "GET" ? itemOrCatalog(request.nextUrl) : null
  const program = programName(request.headers.get("user-agent"))

  if (asked?.kind === "item") {
    const { item, registry } = asked
    if (shouldCountItemRequest(program)) {
      event.waitUntil(trackRegistryEvent(request, "r.item.requested", { item, registry, program }))
    }
  } else if (asked?.kind === "catalog") {
    event.waitUntil(trackRegistryEvent(request, "r.catalog.requested", { program }))
  }

  return NextResponse.next()
}

// Crawlers walk every item and install nothing, so they don't reach this code
// or its cost. They call themselves Mozilla, and so do the agents that fetch
// for a person ("Claude-User/1.0"), which do count.
export const config = {
  runtime: "nodejs",
  matcher: [
    {
      source: "/r/:path*",
      missing: [{ type: "header", key: "user-agent", value: "Mozilla/.*" }],
    },
    {
      source: "/r/:path*",
      has: [{ type: "header", key: "user-agent", value: "Mozilla/.*-User/.*" }],
    },
  ],
}
