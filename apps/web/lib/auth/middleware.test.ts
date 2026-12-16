// The real middleware.ts, with the real Auth0 library, in its own process,
// against a fake Auth0 over HTTPS and a fake Postgres, with made-up values.
// Only the exact sign-in requests reach Auth0, a bad base URL denies them all,
// sign-in works end to end, failures deny with fixed text, Next's own errors
// still get through, and nothing private reaches the output.
//
// Each scenario runs in middleware-scenarios.ts. Its certificate is made by
// test-certificate.ts and trusted only by that process (NODE_EXTRA_CA_CERTS).
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { spawn } from "node:child_process"
import { existsSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { describe, it, type TestContext } from "node:test"
import { AUTH0_MARKS, LIBRARY_TELEMETRY, LIBRARY_USER_AGENT, MADE_UP } from "./middleware-made-up.ts"
import { testCertificate } from "./test-certificate.ts"

const SCENARIOS = join(import.meta.dirname, "middleware-scenarios.ts")
const trusted = testCertificate()
const untrusted = testCertificate()

interface Run {
  code: number | null
  output: string
  result: Record<string, any>
  /** The sign-in values the scenario made. Never printed. */
  generated: string[]
}

function scenario(name: string): Promise<Run> {
  // In the certificate's private folder (700). Read once, then deleted.
  const generatedPath = join(trusted.folder, `generated-${name}.json`)
  return new Promise((resolve) => {
    const child = spawn(
      process.execPath,
      [SCENARIOS, name, join(trusted.folder, "key.pem"), trusted.certificatePath, join(untrusted.folder, "key.pem"), untrusted.certificatePath, generatedPath],
      {
        cwd: join(import.meta.dirname, "..", ".."),
        // Only what it needs. NODE_EXTRA_CA_CERTS reaches this process only.
        env: {
          PATH: process.env.PATH ?? "",
          HOME: process.env.HOME ?? "",
          TMPDIR: process.env.TMPDIR ?? "",
          NODE_EXTRA_CA_CERTS: trusted.certificatePath,
        },
      }
    )
    let output = ""
    child.stdout.on("data", (chunk) => (output += chunk))
    child.stderr.on("data", (chunk) => (output += chunk))
    const timer = setTimeout(() => child.kill("SIGKILL"), 60_000)
    child.on("close", (code) => {
      clearTimeout(timer)
      const line = output.split("\n").find((l) => l.startsWith("RESULT "))
      const result = line ? JSON.parse(line.slice(7)) : {}
      let generated: string[] = []
      if (existsSync(generatedPath)) {
        generated = JSON.parse(readFileSync(generatedPath, "utf8"))
        rmSync(generatedPath)
      }
      // A crash only reports the error's name, code and stack frames.
      if (code !== 0) assert.fail(`${name} crashed: ${JSON.stringify(result.crashed ? result : { noResult: true })}`)
      resolve({ code, output, result, generated })
    })
  })
}

// Nothing from our request, the person or the app may appear, anywhere.
const OURS = [...Object.values(MADE_UP), LIBRARY_USER_AGENT, LIBRARY_TELEMETRY]
function noLeaks(run: Run, t: TestContext) {
  // No DNS lookup, and no connection to anything but the fake servers, was
  // even attempted. Every TLS connection the fake Auth0 accepted came through
  // the redirect, so nothing got around it. A resolver that doesn't use
  // dns.lookup isn't covered (see tls-redirect.ts).
  const network = run.result.network
  assert.equal(network.dnsLookups, 0, "a DNS lookup was attempted")
  assert.equal(network.tlsRefused, 0, "a TLS connection to something else was attempted")
  assert.equal(network.tcpRefused, 0, "a connection to something else was attempted")
  // A worker or child process wouldn't have the guard, so none may start.
  assert.equal(network.processesOrWorkers, 0, "a child process or worker thread was started")
  assert.ok(network.fakeConnections <= network.tlsRedirected, "a connection reached the fake Auth0 without the redirect")
  if (network.requestsSeen > 0) assert.ok(network.tlsRedirected > 0, "requests reached the fake Auth0 without the redirect")
  // The proof, as plain numbers, for the report.
  t.diagnostic(
    `counts: dnsLookups ${network.dnsLookups}, tlsRefused ${network.tlsRefused}, tcpRefused ${network.tcpRefused}, ` +
      `processesOrWorkers ${network.processesOrWorkers}, tcpAllowed ${network.tcpAllowed}, ` +
      `tlsRedirected ${network.tlsRedirected}, fakeConnections ${network.fakeConnections}, requestsSeen ${network.requestsSeen}`
  )
  const found = OURS.filter((value) => run.output.includes(value))
  assert.deepEqual(found.length, 0, "our request, the person or the app reached the output")
  // The sign-in values made during the run: states, nonces, code challenges
  // and verifiers, cookie values and tokens. Only how many are reported.
  assert.equal(run.generated.length, run.result.generated, "the generated values file doesn't match RESULT")
  const leaked = run.generated.filter((value) => run.output.includes(value) || run.output.includes(encodeURIComponent(value)))
  assert.equal(leaked.length, 0, "a sign-in value made during the run reached the output")
  t.diagnostic(`sign-in values made during the run, checked: ${run.generated.length}`)
  // Auth0's own answer may be in the library's log (accepted). Reported apart.
  const auth0 = Object.entries(AUTH0_MARKS).filter(([, mark]) => run.output.includes(mark)).map(([name]) => name)
  t.diagnostic(`Auth0's own answer in the output: ${auth0.length ? auth0.join(", ") : "nothing"}`)
}

const lines = (run: Run) => run.output.split("\n").filter((line) => line && !line.startsWith("RESULT "))

describe("only the exact sign-in requests reach Auth0", () => {
  it("answers 404 to other paths, methods and parameters, and Auth0 never sees them", async (t) => {
    const run = await scenario("paths")
    assert.equal(run.code, 0)
    for (const [request, status] of Object.entries(run.result.statuses as Record<string, number>)) {
      assert.equal(status, 404, request)
    }
    assert.equal(run.result.requestsSeen, 0)
    noLeaks(run, t)
  })

  for (const name of ["base-missing", "base-list", "base-invalid", "base-other-port"]) {
    it(`denies login, logout and the callback with a 503 for ${name}, without calling Auth0`, async (t) => {
      const run = await scenario(name)
      assert.equal(run.code, 0)
      for (const [request, status] of Object.entries(run.result.statuses as Record<string, number>)) {
        assert.equal(status, 503, request)
      }
      assert.equal(run.result.requestsSeen, 0)
      noLeaks(run, t)
    })
  }
})

describe("sign-in, end to end", () => {
  it("sends login to Auth0 asking only for openid, profile and email, and never the request's host", async (t) => {
    const run = await scenario("login")
    assert.equal(run.code, 0)
    const { login, withReturnTo, madeUpHost } = run.result
    assert.ok(login.status >= 300 && login.status < 400)
    assert.equal(login.origin, "https://auth0.madeup-9e1.test")
    assert.equal(login.pathname, "/authorize")
    assert.equal(login.scope, "openid profile email")
    assert.equal(login.redirectUri, "http://localhost:3000/api/auth/callback")
    for (const name of ["audience", "connection", "organization", "prompt", "max_age", "returnTo", "challengeMode"]) {
      assert.ok(!login.params.includes(name), name)
    }
    t.diagnostic(`login parameters sent to Auth0: ${login.params.join(", ")}`)
    assert.equal(withReturnTo.pathname, "/authorize")
    assert.equal(madeUpHost.redirectUri, "http://localhost:3000/api/auth/callback")
    // Three logins, each with its own state, nonce and code challenge.
    assert.ok(run.generated.length >= 9, String(run.generated.length))
    noLeaks(run, t)
  })

  it("sends logout back to the configured base URL", async (t) => {
    const run = await scenario("logout")
    assert.equal(run.code, 0)
    assert.ok(run.result.logout.status >= 300 && run.result.logout.status < 400)
    assert.match(run.result.logout.returnTo, /^http:\/\/localhost:3000\/?$/)
    t.diagnostic(`logout parameters: ${run.result.logout.params.join(", ")}`)
    noLeaks(run, t)
  })

  it("signs in through the callback and goes back to the Dashboard page", async (t) => {
    const run = await scenario("callback-ok")
    assert.equal(run.code, 0)
    const { callback } = run.result
    assert.ok(callback.status >= 300 && callback.status < 400)
    assert.equal(callback.origin, "http://localhost:3000")
    assert.equal(callback.pathname, "/dashboard/team-abc234")
    assert.equal(callback.sessionCookie, true)
    assert.equal(callback.signInQueries, 1)
    // The login's state, nonce, code challenge and transaction cookie, then
    // the code verifier, the ID token and the session cookie.
    assert.ok(run.generated.length >= 7, String(run.generated.length))
    noLeaks(run, t)
  })

  it("signs nobody in with a wrong state", async (t) => {
    const run = await scenario("callback-wrong-state")
    assert.equal(run.code, 0)
    assert.equal(run.result.callback.sessionCookie, false)
    assert.equal(run.result.callback.signInQueries, 0)
    assert.ok(run.generated.length >= 4, String(run.generated.length))
    noLeaks(run, t)
  })

  it("sends an error from Auth0 to /?signin=failed, without showing its text", async (t) => {
    const run = await scenario("callback-error")
    assert.equal(run.code, 0)
    assert.equal(run.result.callback.signinFailed, true)
    assert.equal(run.result.callback.sessionCookie, false)
    assert.ok(run.generated.length >= 4, String(run.generated.length))
    noLeaks(run, t)
  })
})

describe("failures deny access with fixed text", () => {
  it("lets the Dashboard through with missing, invalid or cut-short session cookies", async (t) => {
    const run = await scenario("dashboard-cookies")
    assert.equal(run.code, 0)
    for (const [cookie, status] of Object.entries(run.result.statuses as Record<string, number>)) {
      assert.equal(status, 200, cookie)
    }
    noLeaks(run, t)
  })

  it("denies the Dashboard with a fixed 503 when the client can't be built", async (t) => {
    const run = await scenario("dashboard-no-base")
    assert.equal(run.code, 0)
    assert.deepEqual(run.result.dashboard, { status: 503, body: "Sign-in isn't available right now." })
    assert.deepEqual(lines(run), ["auth: the sign-in middleware failed"])
    noLeaks(run, t)
  })

  it("lets Next's own errors through, and turns any other error into a fixed 503", async (t) => {
    const run = await scenario("rethrow")
    assert.equal(run.code, 0)
    assert.equal(run.result.rethrow.nextError, "NEXT_REDIRECT")
    assert.deepEqual(run.result.rethrow.plainError, { status: 503, body: "Sign-in isn't available right now." })
    assert.deepEqual(lines(run), ["auth: the sign-in middleware failed (57P01)"])
    noLeaks(run, t)
  })

  it("treats a failing getSession() as nobody signed in", async (t) => {
    const run = await scenario("getsession-fails")
    assert.equal(run.code, 0)
    assert.equal(run.result.identity, "null")
    assert.deepEqual(lines(run), ["auth: could not read the session"])
    noLeaks(run, t)
  })
})

describe("when Auth0 can't be reached or answers badly", () => {
  const modes = ["429", "500", "redirect", "invalid-json", "wrong-type", "issuer-mismatch", "missing-issuer", "not-object", "too-big", "hang", "drop"]
  for (const custom of [false, true]) {
    for (const mode of modes) {
      const name = `discovery-${mode}${custom ? "-customfetch" : ""}`
      // A library behavior we accept (reviewed for #196): it takes a valid
      // discovery document even when it's served as text/html, and the login
      // goes on normally. The document still has to be valid and its issuer
      // has to match, so it's not a privacy problem. Every leak and count
      // check still runs.
      const accepted = mode === "wrong-type"
      it(`${accepted ? "goes on to a normal login" : "fails login without a redirect"}: ${name}`, async (t) => {
        const run = await scenario(name)
        assert.equal(run.code, 0)
        const { discovery } = run.result
        if (accepted) {
          assert.equal(discovery.redirectedToAuth0, true)
          assert.ok(discovery.status >= 300 && discovery.status < 400, String(discovery.status))
        } else {
          assert.equal(discovery.redirectedToAuth0, false)
          assert.ok(discovery.status >= 400, String(discovery.status))
        }
        assert.ok(discovery.requestsSeen >= 1)
        // Our discovery request carries exactly the library's fixed headers
        // (or, with customFetch, the markers that replace them).
        assert.equal(discovery.userAgentExact, true)
        assert.equal(discovery.telemetryExact, true)
        t.diagnostic(`${custom ? "with" : "without"} customFetch, header names: ${discovery.headerNames.join(", ")}`)
        noLeaks(run, t)
      })
    }
  }

  for (const name of ["refused", "tls-untrusted"]) {
    it(`fails login without a redirect: ${name}`, async (t) => {
      const run = await scenario(name)
      assert.equal(run.code, 0)
      assert.equal(run.result.discovery.redirectedToAuth0, false)
      assert.ok(run.result.discovery.status >= 400)
      assert.equal(run.result.discovery.requestsSeen, 0)
      noLeaks(run, t)
    })
  }
})
