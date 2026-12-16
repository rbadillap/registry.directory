import "server-only"
import { NextResponse } from "next/server"
import { Auth0Client } from "@auth0/nextjs-auth0/server"
import { createOrganizations } from "@workspace/organizations"
import { logFailure, report } from "@workspace/organizations/report"
import directory from "@/public/directory.json"
import { directoryKeys } from "@/lib/directory-keys"
import type { DirectoryEntry } from "@/lib/types"
import { database } from "./db"
import { appBaseUrl, AUTH_ROUTES, safeReturnTo } from "./gate"
import { keepSessionClaims, profileFrom } from "./session-claims"

const DIRECTORY_KEYS = directoryKeys((directory as { registries: DirectoryEntry[] }).registries)

let client: Auth0Client | undefined

// Built on first use, so nothing reads the Auth0 variables while the flag is
// off. The SDK reads AUTH0_DOMAIN, AUTH0_CLIENT_ID, AUTH0_CLIENT_SECRET,
// AUTH0_SECRET and APP_BASE_URL from the environment.
export function auth0(): Auth0Client {
  // A missing, unapproved or listed APP_BASE_URL would make the library use
  // the request's host. Refuse to build the client instead.
  const base = appBaseUrl()
  if (!base) throw new Error("APP_BASE_URL isn't an approved base URL")
  client ??= new Auth0Client({
    appBaseUrl: base,
    // Sign-in lives under /api/auth, so no root route is taken from registries.
    routes: {
      ...AUTH_ROUTES,
      profile: "/api/auth/profile",
      accessToken: "/api/auth/access-token",
      backChannelLogout: "/api/auth/backchannel-logout",
    },
    // We only need who you are, never a token to call another API from the browser.
    enableAccessTokenEndpoint: false,
    // Identity only: the subject, and the name and email teammates see in
    // Members. Nothing else from the profile is kept.
    authorizationParameters: { scope: "openid profile email" },
    // The cookie keeps only the subject, name, email and email_verified.
    async beforeSessionSaved(session) {
      return keepSessionClaims(session)
    },

    // The first sign-in creates the person's team, with an automatic handle
    // and the Owner role. Later sign-ins find it.
    async onCallback(error, ctx, session) {
      // The checked base URL, never the request's host. Without one the
      // middleware never lets the callback through, but this doesn't rely on it.
      const base = appBaseUrl()
      const failed = (): NextResponse =>
        base
          ? NextResponse.redirect(new URL("/?signin=failed", base))
          : new NextResponse("Sign-in isn't available right now.", { status: 503 })
      if (error || !session || !base) return failed()
      try {
        // From the verified ID token in the session, never from the request.
        // The email is kept only when Auth0 says it's verified.
        await createOrganizations({ db: database() }).signIn(
          session.user.sub,
          { directoryKeys: DIRECTORY_KEYS },
          profileFrom(session.user)
        )
        // Only a Dashboard path, checked again here. Anything else goes home.
        const target = (ctx.returnTo && safeReturnTo(ctx.returnTo, base)) || "/"
        return NextResponse.redirect(new URL(target, base))
      } catch (failure) {
        report(logFailure, "auth: could not finish the sign-in", failure)
        return failed()
      }
    },
  })
  return client
}

export { DIRECTORY_KEYS }
