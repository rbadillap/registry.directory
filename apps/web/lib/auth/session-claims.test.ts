// The session cookie keeps only the claims we use, and sign-in takes the name
// and email from them.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import { keepSessionClaims, profileFrom, SESSION_CLAIMS } from "./session-claims.ts"

const CLAIMS = {
  sub: "auth0|madeup",
  name: "Made Up Person",
  email: "madeup@example.invalid",
  email_verified: true,
  picture: "https://example.invalid/madeup.png",
  nickname: "madeup",
  given_name: "Made",
  family_name: "Up",
  updated_at: "2026-01-01T00:00:00.000Z",
  sid: "madeup-sid",
  org_id: "org_madeup",
}

describe("keepSessionClaims", () => {
  it("keeps only sub, name, email and email_verified", () => {
    const kept = keepSessionClaims({ user: { ...CLAIMS } })
    assert.deepEqual(kept.user, {
      sub: "auth0|madeup",
      name: "Made Up Person",
      email: "madeup@example.invalid",
      email_verified: true,
    })
    assert.deepEqual([...SESSION_CLAIMS], ["sub", "name", "email", "email_verified"])
  })

  it("keeps the rest of the session, and doesn't change the original", () => {
    const session = {
      user: { ...CLAIMS },
      tokenSet: { accessToken: "madeup-at", expiresAt: 1 },
      internal: { sid: "madeup-sid", createdAt: 1 },
    }
    const kept = keepSessionClaims(session)
    assert.deepEqual(kept.tokenSet, session.tokenSet)
    assert.deepEqual(kept.internal, session.internal)
    assert.equal(session.user.picture, CLAIMS.picture)
  })

  it("adds no claim the session didn't have", () => {
    assert.deepEqual(keepSessionClaims({ user: { sub: "auth0|madeup" } }).user, { sub: "auth0|madeup" })
  })

  it("is the hook the Auth0 client runs before writing the cookie", () => {
    const source = readFileSync(new URL("./auth0.ts", import.meta.url), "utf8")
    assert.match(source, /async beforeSessionSaved\(session\) \{\s*return keepSessionClaims\(session\)\s*\}/)
  })
})

describe("profileFrom", () => {
  it("takes the name, the email and whether it's verified", () => {
    assert.deepEqual(profileFrom(CLAIMS), {
      name: "Made Up Person",
      email: "madeup@example.invalid",
      emailVerified: true,
    })
    assert.deepEqual(profileFrom(undefined), { name: undefined, email: undefined, emailVerified: undefined })
  })
})
