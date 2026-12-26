import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server"
import { trackR } from "@/lib/r-analytics"
import { itemOrCatalog, programName } from "@/lib/r-requests"

// Counts what programs ask /r for. The CDN answers most of those requests
// without running the route, and middleware runs before the CDN. It never
// changes the answer, and records without making the caller wait.
export function middleware(request: NextRequest, event: NextFetchEvent) {
  const asked = request.method === "GET" ? itemOrCatalog(request.nextUrl) : null
  const program = programName(request.headers.get("user-agent"))

  if (asked?.kind === "item") {
    const { item, registry } = asked
    event.waitUntil(trackR(request, "r.item.requested", { item, registry, program }))
  } else if (asked?.kind === "catalog") {
    event.waitUntil(trackR(request, "r.catalog.requested", { program }))
  }

  return NextResponse.next()
}

export const config = {
  runtime: "nodejs",
  matcher: [
    {
      source: "/r/:path*",
      // Crawlers, which all call themselves Mozilla, walk every item. They
      // install nothing, so they don't reach this code or its cost.
      missing: [{ type: "header", key: "user-agent", value: "Mozilla/.*" }],
    },
  ],
}
