// Runs one sign-in scenario through the app's real middleware.ts, in its own
// process, against a fake Auth0 (HTTPS on 127.0.0.1) and a fake Postgres, with
// made-up values only. middleware.test.ts starts it and reads everything it
// prints. It ends with one line, "RESULT <json>", made only of statuses, names,
// counts and fixed facts, never a value from a request.
//
//   node middleware-scenarios.ts <scenario> <key> <certificate> <untrusted key> <untrusted certificate> <generated file>
//
// The certificate is trusted through NODE_EXTRA_CA_CERTS, which the test sets
// for this process only.
//
// The sign-in values made while it runs (states, nonces, code challenges and
// verifiers, cookie values, tokens) are written, never printed, to <generated
// file>, which is in the test's private folder (700) and is itself 600. The
// test reads it to check that none of them reached the output. Tests only.

import { generateKeyPairSync, createSign } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import { createServer, type IncomingMessage, type ServerResponse } from "node:https"
import { register } from "node:module"
import type { AddressInfo } from "node:net"
import { createServer as createTcpServer } from "node:net"
import { fakePostgres, type Answer } from "../../db/fake-postgres.ts"
import { AUTH0_MARKS, LIBRARY_TELEMETRY, LIBRARY_USER_AGENT, MADE_UP } from "./middleware-made-up.ts"
import { FAKE_AUTH0_HOST, guardNetwork } from "./tls-redirect.ts"

register("./test-hooks.mjs", import.meta.url)

const [scenario = "", keyPath = "", certPath = "", otherKeyPath = "", otherCertPath = "", generatedPath = ""] = process.argv.slice(2)

const BASE = "http://localhost:3000"
const result: Record<string, unknown> = { scenario }

// Every sign-in value made during the run. Values under 8 characters (such as
// an empty cookie that clears another) aren't kept: they could match anything.
const generated = new Set<string>()
function keep(value: string | null | undefined) {
  if (value && value.length >= 8) generated.add(value)
}

// --- The fake Auth0 -----------------------------------------------------------

const signing = generateKeyPairSync("rsa", { modulusLength: 2048 })
const jwk = { ...signing.publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" }
const received: { method: string; path: string; headers: Record<string, string | string[] | undefined> }[] = []
const nonces = new Map<string, string>()
let mode = "ok"
let issuer = ""

const b64url = (value: string | Buffer) => Buffer.from(value).toString("base64url")
function idToken(nonce: string): string {
  const now = Math.floor(Date.now() / 1000)
  const head = b64url(JSON.stringify({ alg: "RS256", kid: "k1", typ: "JWT" }))
  const body = b64url(JSON.stringify({ iss: issuer, sub: MADE_UP.subject, aud: MADE_UP.clientId, iat: now, exp: now + 3600, nonce }))
  const signature = createSign("RSA-SHA256").update(`${head}.${body}`).sign(signing.privateKey)
  return `${head}.${body}.${b64url(signature)}`
}

function json(res: ServerResponse, status: number, value: unknown, headers: Record<string, string> = {}) {
  res.writeHead(status, { "content-type": "application/json", ...headers })
  res.end(JSON.stringify(value))
}

const marked = { "set-cookie": `cdn=${AUTH0_MARKS.cookie}; Path=/`, "x-madeup": AUTH0_MARKS.header }

function discovery(res: ServerResponse, req: IncomingMessage) {
  const doc = {
    issuer,
    authorization_endpoint: `${issuer}authorize`,
    token_endpoint: `${issuer}oauth/token`,
    jwks_uri: `${issuer}.well-known/jwks.json`,
    end_session_endpoint: `${issuer}oidc/logout`,
    response_types_supported: ["code"],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["RS256"],
  }
  switch (mode) {
    case "ok":
      return json(res, 200, doc)
    case "429":
    case "500":
      return json(res, Number(mode), { error: AUTH0_MARKS.body }, marked)
    case "redirect":
      // To the same made-up host, so following it never leaves the fake.
      res.writeHead(302, { location: `https://${FAKE_AUTH0_HOST}/elsewhere`, ...marked })
      return res.end(AUTH0_MARKS.body)
    case "invalid-json":
      res.writeHead(200, { "content-type": "application/json", ...marked })
      return res.end(`{ not json ${AUTH0_MARKS.body}`)
    case "wrong-type":
      res.writeHead(200, { "content-type": "text/html", ...marked })
      return res.end(JSON.stringify(doc))
    case "issuer-mismatch":
      return json(res, 200, { ...doc, issuer: "https://madeup-other-issuer.invalid/" }, marked)
    case "missing-issuer": {
      const { issuer: _, ...rest } = doc
      return json(res, 200, rest, marked)
    }
    case "not-object":
      return json(res, 200, [AUTH0_MARKS.body], marked)
    case "too-big":
      return json(res, 200, { ...doc, padding: `${AUTH0_MARKS.body}${"x".repeat(20 * 1024 * 1024)}` }, marked)
    case "hang":
      return // never answers
    case "drop":
      return req.socket.destroy()
  }
}

function auth0(req: IncomingMessage, res: ServerResponse) {
  let body = ""
  req.on("data", (chunk) => (body += chunk))
  req.on("end", () => {
    const path = new URL(req.url ?? "/", issuer).pathname
    received.push({ method: req.method ?? "", path, headers: req.headers })
    if (path === "/.well-known/openid-configuration") return discovery(res, req)
    if (path === "/.well-known/jwks.json") return json(res, 200, { keys: [jwk] })
    if (path === "/oauth/token") {
      const form = new URLSearchParams(body)
      keep(form.get("code_verifier"))
      const nonce = nonces.get(form.get("code") ?? "")
      if (!nonce) return json(res, 400, { error: "invalid_grant" })
      const token = idToken(nonce)
      keep(token)
      return json(res, 200, { access_token: MADE_UP.accessToken, id_token: token, token_type: "Bearer", expires_in: 3600 })
    }
    json(res, 404, { error: "not_found" })
  })
}

// TLS connections the fake Auth0 accepted, to compare with the guard's count.
let fakeConnections = 0

async function startAuth0(key: string, cert: string) {
  const server = createServer({ key: readFileSync(key), cert: readFileSync(cert) }, auth0)
  server.on("secureConnection", () => fakeConnections++)
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  const { address, port } = server.address() as AddressInfo
  if (address !== "127.0.0.1") throw new Error("the fake Auth0 isn't on 127.0.0.1")
  return port
}

// --- The fake Postgres --------------------------------------------------------

const pgAnswer = (sql: string): Answer =>
  /current_user/.test(sql)
    ? { rows: [{ role: "app_user" }] }
    : /organizations\.sign_in/.test(sql)
      ? { rows: [{ user_id: "u1", team_id: "t1", handle: "team-abc234", team_created: true }] }
      : /user_id_for/.test(sql)
        ? { rows: [{ id: "u1" }] }
        : { error: { S: "ERROR", C: "42601", M: "unexpected" } }

// --- Requests -----------------------------------------------------------------

type Summary = { status: number; location: { origin: string; pathname: string; params: Record<string, string> } | null; cookies: string[]; body: string }

// Every response goes through here, so each state, nonce, code challenge and
// cookie value the middleware makes is kept for the output check.
async function summary(response: Response & { cookies?: { getAll(): { name: string; value: string }[] } }): Promise<Summary> {
  const location = response.headers.get("location")
  let parsed: Summary["location"] = null
  if (location) {
    const url = new URL(location, BASE)
    parsed = { origin: url.origin, pathname: url.pathname, params: Object.fromEntries(url.searchParams) }
    for (const name of ["state", "nonce", "code_challenge", "code"]) keep(url.searchParams.get(name))
  }
  const all = response.cookies?.getAll() ?? []
  for (const cookie of all) keep(cookie.value)
  // The library names each transaction cookie after its state, so that part
  // of the name is replaced: RESULT never holds a state.
  const cookies = all.map((cookie) => (cookie.name.startsWith("__txn_") ? "__txn_<state>" : cookie.name))
  const body = location ? "" : (await response.text()).slice(0, 200)
  return { status: response.status, location: parsed, cookies, body }
}

async function main() {
  const pg = await fakePostgres({ answer: pgAnswer })
  let auth0Port = await startAuth0(keyPath, certPath)
  if (scenario === "refused") {
    // A listener that stays open and drops every connection at once, so the
    // port can't be taken by anything else before the library connects.
    const dropping = createTcpServer((socket) => socket.destroy())
    await new Promise<void>((resolve) => dropping.listen(0, "127.0.0.1", resolve))
    auth0Port = (dropping.address() as AddressInfo).port
  }
  if (scenario === "tls-untrusted") auth0Port = await startAuth0(otherKeyPath, otherCertPath)
  // The library only accepts a plain hostname on 443. In this process, only
  // that name reaches the fake Auth0, only the fake servers' ports can be
  // connected to, and no DNS lookup can happen. Everything else fails at once.
  const network = guardNetwork([auth0Port, pg.port])
  issuer = `https://${FAKE_AUTH0_HOST}/`

  const base: Record<string, string | undefined> = {
    "base-missing": undefined,
    "base-list": `${BASE},https://madeup-other.invalid`,
    "base-invalid": "not a url",
    "base-other-port": "http://localhost:3001",
  }
  Object.assign(process.env, {
    DASHBOARD_ENABLED: "true",
    AUTH0_DOMAIN: FAKE_AUTH0_HOST,
    AUTH0_CLIENT_ID: MADE_UP.clientId,
    AUTH0_CLIENT_SECRET: MADE_UP.clientSecret,
    AUTH0_SECRET: MADE_UP.cookieSecret,
    APP_DATABASE_URL: `postgresql://madeup_user:${MADE_UP.dbPassword}@127.0.0.1:${pg.port}/madeup_db`,
  })
  if (scenario in base) {
    if (base[scenario] === undefined) delete process.env.APP_BASE_URL
    else process.env.APP_BASE_URL = base[scenario]
  } else {
    process.env.APP_BASE_URL = BASE
  }

  const { NextRequest } = await import("next/server")
  const { middleware } = await import("../../middleware.ts")
  const request = (path: string, init: { method?: string; cookie?: string; host?: string } = {}) =>
    new NextRequest(new URL(path, init.host ? `http://${init.host}` : BASE), {
      method: init.method ?? "GET",
      headers: init.cookie ? { cookie: init.cookie } : {},
    })
  const run = async (path: string, init?: Parameters<typeof request>[1]) => summary((await middleware(request(path, init))) as never)

  if (scenario === "paths") {
    const paths = ["/api/auth", "/api/auth/", "/api/auth/profile", "/api/auth/access-token", "/api/auth/backchannel-logout",
      "/api/auth/login/", "/api/auth/Login", "/api/auth/%6Cogin", "/api/auth/login.json",
      // A different case anywhere in the prefix still goes through the gate.
      "/API/AUTH/LOGIN", "/Api/auth/login", "/api/AUTH/login", "/API/auth/logout", "/Api/Auth/callback?code=x&state=y"]
    const statuses: Record<string, number> = {}
    for (const path of paths) statuses[path] = (await run(path)).status
    for (const method of ["HEAD", "POST", "OPTIONS", "PUT", "DELETE"]) statuses[`${method} /api/auth/login`] = (await run("/api/auth/login", { method })).status
    for (const search of ["?scope=openid%20offline_access", "?audience=x", "?prompt=none", "?_rsc=abc123", "?returnTo=//example.invalid", "?returnTo=/dashboard&returnTo=/dashboard"]) {
      statuses[`login${search}`] = (await run(`/api/auth/login${search}`)).status
    }
    statuses["logout?returnTo=/"] = (await run("/api/auth/logout?returnTo=/")).status
    statuses["callback?code=x&state=y&connect_code=z"] = (await run("/api/auth/callback?code=x&state=y&connect_code=z")).status
    result.statuses = statuses
    result.requestsSeen = received.length
  } else if (scenario in base) {
    result.statuses = {
      login: (await run("/api/auth/login")).status,
      logout: (await run("/api/auth/logout")).status,
      callback: (await run("/api/auth/callback?code=x&state=y")).status,
      "login, made-up host": (await run("/api/auth/login", { host: MADE_UP.host })).status,
    }
    result.requestsSeen = received.length
  } else if (scenario === "login") {
    const plain = await run("/api/auth/login")
    const withReturn = await run("/api/auth/login?returnTo=%2Fdashboard%2Fteam-abc234")
    const host = await run("/api/auth/login", { host: MADE_UP.host })
    result.login = { status: plain.status, origin: plain.location?.origin, pathname: plain.location?.pathname, params: Object.keys(plain.location?.params ?? {}).sort(), scope: plain.location?.params.scope, redirectUri: plain.location?.params.redirect_uri, cookies: plain.cookies }
    result.withReturnTo = { status: withReturn.status, pathname: withReturn.location?.pathname }
    result.madeUpHost = { status: host.status, redirectUri: host.location?.params.redirect_uri }
  } else if (scenario === "logout") {
    const out = await run("/api/auth/logout")
    result.logout = { status: out.status, origin: out.location?.origin, pathname: out.location?.pathname, params: Object.keys(out.location?.params ?? {}).sort(), returnTo: out.location?.params.post_logout_redirect_uri ?? out.location?.params.returnTo }
  } else if (scenario.startsWith("callback")) {
    const login = await middleware(request("/api/auth/login?returnTo=%2Fdashboard%2Fteam-abc234"))
    const loginSummary = await summary(login as never)
    const state = loginSummary.location?.params.state ?? ""
    nonces.set(MADE_UP.code, loginSummary.location?.params.nonce ?? "")
    const txn = (login as unknown as { cookies: { getAll(): { name: string; value: string }[] } }).cookies.getAll()
    const cookie = txn.map((c) => `${c.name}=${c.value}`).join("; ")
    const search =
      scenario === "callback-ok" ? `?code=${MADE_UP.code}&state=${state}`
        : scenario === "callback-wrong-state" ? `?code=${MADE_UP.code}&state=${MADE_UP.wrongState}`
          : `?error=access_denied&error_description=${MADE_UP.errorDescription}&state=${state}`
    const out = await run(`/api/auth/callback${search}`, { cookie })
    result.callback = { status: out.status, origin: out.location?.origin, pathname: out.location?.pathname, signinFailed: out.location?.params.signin === "failed", sessionCookie: out.cookies.includes("__session"), signInQueries: pg.queries.filter((sql) => /organizations\.sign_in/.test(sql)).length }
  } else if (scenario === "dashboard-cookies") {
    const statuses: Record<string, number> = {}
    for (const [name, cookie] of Object.entries({
      none: "",
      garbage: `__session=${MADE_UP.sessionCookie}`,
      "cut short": `__session=${MADE_UP.sessionCookie.slice(0, 5)}`,
      "only a later chunk": `__session__1=${MADE_UP.sessionCookie}`,
    })) statuses[name] = (await run("/dashboard/team-abc234", { cookie })).status
    result.statuses = statuses
  } else if (scenario === "dashboard-no-base") {
    process.env.APP_BASE_URL = "not a url"
    const out = await run("/dashboard/team-abc234")
    result.dashboard = { status: out.status, body: out.body }
  } else if (scenario === "rethrow") {
    const { auth0: client } = await import("./auth0.ts")
    const { redirect } = await import("next/navigation")
    const instance = client()
    const original = instance.middleware.bind(instance)
    instance.middleware = (async () => redirect("/madeup-next-redirect")) as never
    let rethrown = "none"
    try {
      await middleware(request("/dashboard/team-abc234"))
    } catch (error) {
      rethrown = String((error as { digest?: unknown }).digest ?? "").startsWith("NEXT_REDIRECT") ? "NEXT_REDIRECT" : "other"
    }
    instance.middleware = (async () => {
      throw Object.assign(new Error(`${MADE_UP.subject} ${MADE_UP.dbPassword}`), { code: "57P01" })
    }) as never
    const plain = await run("/dashboard/team-abc234")
    instance.middleware = original
    result.rethrow = { nextError: rethrown, plainError: { status: plain.status, body: plain.body } }
  } else if (scenario === "getsession-fails") {
    const { getIdentity } = await import("./index.ts")
    result.identity = await getIdentity().then((value) => (value === null ? "null" : "not null"), () => "threw")
  } else if (scenario.startsWith("discovery-") || scenario === "refused" || scenario === "tls-untrusted") {
    const custom = scenario.endsWith("-customfetch")
    mode = scenario.replace(/^discovery-/, "").replace(/-customfetch$/, "")
    if (scenario === "refused" || scenario === "tls-untrusted") mode = "ok"
    let out: Summary
    if (custom) {
      // Its own client, like the app's but with a customFetch that replaces
      // the value of each header the library sets with a made-up marker.
      const { Auth0Client } = await import("@auth0/nextjs-auth0/server")
      const client = new Auth0Client({
        appBaseUrl: BASE,
        routes: { login: "/api/auth/login", logout: "/api/auth/logout", callback: "/api/auth/callback" },
        authorizationParameters: { scope: "openid profile email" },
        async customFetch(input: RequestInfo | URL, init?: RequestInit) {
          const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
          if (headers.has("user-agent")) headers.set("user-agent", MADE_UP.ua)
          if (headers.has("auth0-client")) headers.set("auth0-client", MADE_UP.telemetry)
          return fetch(input, { ...init, headers })
        },
      } as never)
      out = await summary((await client.middleware(request("/api/auth/login"))) as never)
    } else {
      out = await run("/api/auth/login")
    }
    const first = received.find((entry) => entry.path === "/.well-known/openid-configuration")
    result.discovery = {
      mode,
      customFetch: custom,
      status: out.status,
      redirectedToAuth0: out.location?.origin === `https://${FAKE_AUTH0_HOST}`,
      requestsSeen: received.length,
      headerNames: first ? Object.keys(first.headers).sort() : [],
      // Only true or false: the values themselves are what the test looks for.
      userAgentExact: first?.headers["user-agent"] === (custom ? MADE_UP.ua : LIBRARY_USER_AGENT),
      telemetryExact: first?.headers["auth0-client"] === (custom ? MADE_UP.telemetry : LIBRARY_TELEMETRY),
    }
  } else {
    result.error = "unknown scenario"
  }

  // What the guard saw, and how many TLS connections the fake Auth0 accepted.
  result.network = { ...network, fakeConnections, requestsSeen: received.length }
  // The values go to the private file; RESULT only says how many.
  writeFileSync(generatedPath, JSON.stringify([...generated]), { mode: 0o600 })
  result.generated = generated.size
  console.log(`RESULT ${JSON.stringify(result)}`)
  process.exit(0)
}

main().catch((error) => {
  // Never the message, which could hold a made-up value: only the error's
  // name, a code that looks like one, and the stack's file and line frames.
  const e = error as { name?: unknown; code?: unknown; stack?: unknown }
  const frames = String(e.stack ?? "")
    .split("\n")
    .filter((line) => line.startsWith("    at "))
    .slice(0, 6)
    .map((line) => line.replace(/^.*\(?((?:file:\/\/|node:|\/)[^():]+:\d+:\d+)\)?$/, "$1"))
  const code = typeof e.code === "string" && /^[A-Z0-9_]{2,40}$/.test(e.code) ? e.code : undefined
  console.log(`RESULT ${JSON.stringify({ scenario, crashed: typeof e.name === "string" ? e.name : "unknown", code, frames })}`)
  process.exit(1)
})
