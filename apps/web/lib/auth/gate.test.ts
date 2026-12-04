// Only the exact requests our sign-in flow uses may reach Auth0. Everything
// else under /api/auth gets a plain 404, before the library sees it.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import { appBaseUrl, AUTH_ROUTES, checkAuthRequest, safeReturnTo } from "./gate.ts"

// A made-up base for the tests. The app only ever uses appBaseUrl().
const BASE = "http://localhost:3000"
const MARKER = "madeup-marker-7c1"
const { login, logout, callback } = AUTH_ROUTES

const check = (pathname: string, search = "", method = "GET") => checkAuthRequest(method, pathname, search, BASE)
const allowed = (pathname: string, search = "") => assert.deepEqual(check(pathname, search), { allow: true }, `${pathname}${search}`)
const notFound = (pathname: string, search = "", method = "GET") =>
  assert.deepEqual(check(pathname, search, method), { allow: false, status: 404 }, `${method} ${pathname}${search}`)

describe("paths and methods", () => {
  it("lets through only the three exact paths", () => {
    for (const path of [login, logout]) allowed(path)
    allowed(callback, "?code=x&state=y")
  })

  it("answers 404 to every other path and spelling", () => {
    const paths = [
      "/api/auth",
      "/api/auth/",
      "/api/auth/profile",
      "/api/auth/access-token",
      "/api/auth/backchannel-logout",
      "/api/auth/connect",
      `${login}/`,
      `${logout}/`,
      `${callback}/`,
      "/api/auth/Login",
      "/API/auth/login",
      "/api/auth/%6Cogin",
      "/api/auth/login%2F",
      "/api/auth//login",
      "/api/auth/./login",
      "/api/auth/../auth/login",
      "/api/auth/login.json",
    ]
    for (const path of paths) notFound(path)
  })

  it("only accepts GET", () => {
    for (const method of ["HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "get"]) {
      for (const path of [login, logout, callback]) notFound(path, "", method)
    }
  })
})

describe("the base URL", () => {
  it("is only the approved one, never a list or anything else", () => {
    assert.equal(appBaseUrl("http://localhost:3000"), "http://localhost:3000")
    const refused = [
      undefined,
      "",
      "http://127.0.0.1:3000",
      "http://localhost:3000/",
      "http://localhost:3001",
      "https://localhost:3000",
      "http://localhost:3000,http://example.invalid",
      "http://localhost:3000 ",
      "http://example.invalid",
    ]
    for (const value of refused) assert.equal(appBaseUrl(value), null, String(value))
  })

  it("denies all three routes with a 503 when there isn't one", () => {
    for (const [path, search] of [[login, ""], [logout, ""], [callback, "?code=x&state=y"]] as const) {
      assert.deepEqual(checkAuthRequest("GET", path, search, null), { allow: false, status: 503 })
    }
  })

  it("still answers 404 to other paths and methods without one", () => {
    assert.deepEqual(checkAuthRequest("GET", "/api/auth/profile", "", null), { allow: false, status: 404 })
    assert.deepEqual(checkAuthRequest("POST", login, "", null), { allow: false, status: 404 })
  })
})

describe("login", () => {
  it("accepts no parameters, or one returnTo inside the Dashboard", () => {
    allowed(login)
    for (const target of ["/dashboard", "/dashboard/team-7k3m9q", "/dashboard/team-7k3m9q/brand", "/dashboard/Team_A"]) {
      allowed(login, `?returnTo=${target}`)
      allowed(login, `?returnTo=${encodeURIComponent(target)}`)
    }
  })

  it("refuses every other parameter, a repeated one, and encoded or differently cased names", () => {
    const searches = [
      "?scope=openid",
      "?scope=openid%20offline_access",
      "?audience=x",
      "?connection=x",
      "?organization=x",
      "?prompt=none",
      "?max_age=0",
      "?challengeMode=popup",
      "?_rsc=abc123",
      "?returnTo=/dashboard&_rsc=abc123",
      "?returnTo=/dashboard&scope=openid",
      "?returnTo=/dashboard&returnTo=/dashboard",
      "?ReturnTo=/dashboard",
      "?returnto=/dashboard",
      "?%72eturnTo=/dashboard",
      "?returnTo%3D/dashboard",
      "?returnTo",
      "?returnTo=",
      "?=x",
      "?&returnTo=/dashboard",
      "?returnTo=/dashboard&",
    ]
    for (const search of searches) notFound(login, search)
  })

  it("refuses every way out of the Dashboard, encoded once and twice", () => {
    const targets = [
      "/",
      "/dashboardx",
      "/dashboard/",
      "/dashboard//x",
      "//example.invalid/dashboard",
      "/dashboard/../admin",
      "/dashboard/./x",
      "/dashboard/%2e%2e/admin",
      "/dashboard\\x",
      "/\\example.invalid",
      "/dashboard/x?y=1",
      "/dashboard#x",
      "https://example.invalid/dashboard",
      "http://localhost:3000/dashboard",
      "javascript:alert(1)",
      "/dashboard/\u0000",
      "/dashboard/\n",
      "/dashboard/é",
      "dashboard",
    ]
    for (const target of targets) {
      notFound(login, `?returnTo=${target}`)
      notFound(login, `?returnTo=${encodeURIComponent(target)}`)
      notFound(login, `?returnTo=${encodeURIComponent(encodeURIComponent(target))}`)
    }
    notFound(login, "?returnTo=%2Fdashboard%")
    notFound(login, "?returnTo=%252Fdashboard")
  })

  it("checks a stored returnTo the same way", () => {
    assert.equal(safeReturnTo("/dashboard/team-7k3m9q", BASE), "/dashboard/team-7k3m9q")
    for (const target of ["/", "//example.invalid", "/dashboard/../x", "https://example.invalid/dashboard"]) {
      assert.equal(safeReturnTo(target, BASE), null, target)
    }
    assert.equal(safeReturnTo(`/dashboard/${"a".repeat(600)}`, BASE), null)
  })
})

describe("logout", () => {
  it("accepts no parameters at all", () => {
    allowed(logout)
    for (const search of ["?returnTo=/", "?returnTo=https%3A%2F%2Fexample.invalid", "?state=x", "?federated", "?federated=false", "?_rsc=abc"]) {
      notFound(logout, search)
    }
  })
})

describe("the callback", () => {
  it("accepts the approved success and error responses", () => {
    allowed(callback, "?code=x&state=y")
    allowed(callback, "?state=y&code=x")
    allowed(callback, "?code=x&state=y&iss=https%3A%2F%2Fexample.invalid%2F")
    allowed(callback, "?error=access_denied&state=y")
    allowed(callback, "?error=access_denied&error_description=x&error_uri=y&iss=z&state=y")
  })

  it("refuses missing, repeated, mixed and unknown parameters", () => {
    const searches = [
      "",
      "?code=x",
      "?state=y",
      "?error=access_denied",
      "?code=x&code=x&state=y",
      "?code=x&state=y&state=y",
      "?code=x&state=y&iss=a&iss=a",
      "?code=x&state=y&error_description=x",
      "?code=x&state=y&error_uri=x",
      "?error=x&state=y&code=z",
      "?error=x&error=x&state=y",
      "?code=x&state=y&connect_code=z",
      "?code=x&state=y&response=z",
      "?code=x&state=y&id_token=z",
      "?code=x&state=y&token=z",
      "?code=x&state=y&_rsc=abc",
      "?code=x&state=y&returnTo=/dashboard",
      "?Code=x&state=y",
      "?%63ode=x&state=y",
    ]
    for (const search of searches) notFound(callback, search)
  })
})

describe("what it returns", () => {
  it("never carries a value from the request", () => {
    const searches = [
      `?returnTo=${MARKER}`,
      `?scope=${MARKER}`,
      `?code=${MARKER}&state=${MARKER}`,
      `?error=${MARKER}&error_description=${MARKER}&error_uri=${MARKER}&state=${MARKER}`,
    ]
    for (const path of [login, logout, callback]) {
      for (const search of searches) assert.doesNotMatch(JSON.stringify(check(path, search)), new RegExp(MARKER))
    }
  })
})
