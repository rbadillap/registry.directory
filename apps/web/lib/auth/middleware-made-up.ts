// The made-up values that middleware-scenarios.ts uses, and that
// middleware.test.ts looks for in all of that process's output. Tests only.

export const MADE_UP = {
  clientId: "madeup-client-id-9b1",
  clientSecret: "madeup-client-secret-9b2",
  cookieSecret: `madeup-cookie-secret-9b3-${"x".repeat(40)}`,
  dbPassword: "madeup_password_9b4",
  subject: "auth0|madeup-subject-9b5",
  host: "madeup-host-9c1.invalid",
  errorDescription: "madeup-error-description-9c2",
  sessionCookie: "madeup-session-cookie-9c3",
  ua: "madeup-ua-9d1",
  telemetry: "madeup-telemetry-9d2",
  code: "madeup-code-9d3",
  wrongState: "madeup-state-9c4",
  accessToken: "madeup-access-token-9d4",
}

// What the fake Auth0 puts in its failures. Auth0's own answer may appear in
// the library's log (accepted by the coordinator); the test reports these
// apart and doesn't fail on them.
export const AUTH0_MARKS = { cookie: "madeup-auth0-cookie-9a1", header: "madeup-auth0-header-9a2", body: "madeup-auth0-body-9a3" }

// The two headers the library sets on its requests to Auth0, with their fixed
// values in 4.33.0.
export const LIBRARY_USER_AGENT = "nextjs-auth0/4.33.0"
export const LIBRARY_TELEMETRY = Buffer.from(JSON.stringify({ name: "nextjs-auth0", version: "4.33.0" })).toString("base64")
