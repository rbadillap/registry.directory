import { unstable_rethrow } from "next/navigation"
import { NextResponse, type NextRequest } from "next/server"
import { logFailure, report } from "@workspace/organizations/report"
import { dashboardEnabled } from "@/lib/auth/flag"
import { appBaseUrl, checkAuthRequest } from "@/lib/auth/gate"

// Sign-in for the Dashboard. With DASHBOARD_ENABLED off (production today)
// this does nothing and /api/auth/* answers 404, as before. It only runs on
// the Dashboard's own paths, so the public site never waits on it.
//
// Under /api/auth, only the exact requests our flow uses reach Auth0 (see
// lib/auth/gate.ts). Any failure here denies access with a fixed message, and
// nothing from the error is shown or logged.
export async function middleware(request: NextRequest) {
  if (!dashboardEnabled()) return NextResponse.next()

  // Compared without case, so /API/AUTH/login also goes through the gate, which
  // only allows the exact spelling, and gets a 404 before the library runs.
  if (request.nextUrl.pathname.toLowerCase().startsWith("/api/auth")) {
    const gate = checkAuthRequest(request.method, request.nextUrl.pathname, request.nextUrl.search, appBaseUrl())
    if (!gate.allow) {
      return gate.status === 404
        ? new NextResponse("Not found.", { status: 404 })
        : new NextResponse("Sign-in isn't available right now.", { status: 503 })
    }
  }

  try {
    const { auth0 } = await import("@/lib/auth/auth0")
    return await auth0().middleware(request)
  } catch (error) {
    unstable_rethrow(error)
    report(logFailure, "auth: the sign-in middleware failed", error)
    return new NextResponse("Sign-in isn't available right now.", { status: 503 })
  }
}

export const config = {
  // Node, not Edge: the sign-in callback writes to Postgres.
  runtime: "nodejs",
  matcher: ["/api/auth/:path*", "/dashboard/:path*"],
}
