// What the Auth0 session keeps, and what sign-in takes from it. The session
// cookie holds only the claims we use: the subject, and the name and email
// teammates see in Members. Picture, nickname and every other claim are
// dropped before the cookie is written.

import type { SignInProfile } from "@workspace/organizations"

export const SESSION_CLAIMS = ["sub", "name", "email", "email_verified"] as const

type Claims = Record<string, unknown>

/** The session with its user cut down to SESSION_CLAIMS. Everything else in it is kept. */
export function keepSessionClaims<T extends { user: Claims }>(session: T): T {
  const user: Claims = {}
  for (const claim of SESSION_CLAIMS) {
    if (Object.prototype.hasOwnProperty.call(session.user, claim)) user[claim] = session.user[claim]
  }
  return { ...session, user }
}

/** The profile sign-in records, from the session's verified ID token claims. */
export function profileFrom(user: Claims | undefined): SignInProfile {
  return { name: user?.name, email: user?.email, emailVerified: user?.email_verified }
}
