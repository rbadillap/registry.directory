// The Dashboard's access paths at the HTTP layer: the real routes, teamRoute,
// requireTeam, loadTeam, can() and requireCan(), against an in-memory
// Postgres with every migration, as app_user. Only the session, the database
// connection and Next's after() are test doubles (see route-test-hooks.mjs).
// Each path proves its denials, not only its success.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { register } from "node:module"
import { after, before, beforeEach, describe, it } from "node:test"
import { createOrganizations, type SignInResult } from "@workspace/organizations"
import { testDatabase } from "../../db/test-db.ts"
import { SAMPLE_DESIGN_MD } from "../brand/sample.ts"
import { state } from "./route-test-doubles/state.ts"

register("../auth/test-hooks.mjs", import.meta.url)
register("./route-test-hooks.mjs", import.meta.url)

// Loaded after the hooks, so the app's modules get the doubles.
const brandRoute = await import("../../app/api/dashboard/[handle]/brand/route.ts")
const checkRoute = await import("../../app/api/dashboard/[handle]/brand/check/route.ts")
const { requireTeam } = await import("./page.ts")

type Handler = (request: Request, context: { params: Promise<{ handle: string }> }) => Promise<Response>

const URL_BASE = "http://localhost:3000"
const MISSING = "team-zz9zz9"

let owner: SignInResult
let member: SignInResult
let viewer: SignInResult
let noRead: SignInResult
let stranger: SignInResult

function call(handler: Handler, handle: string, body?: unknown, method = "POST") {
  const request = new Request(`${URL_BASE}/api/dashboard/${handle}/brand`, {
    method: body === undefined ? "GET" : method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return handler(request, { params: Promise.resolve({ handle }) })
}

const get = (handle: string) => call(brandRoute.GET, handle)
const put = (handle: string) => call(brandRoute.PUT, handle, { designMd: SAMPLE_DESIGN_MD }, "PUT")
const check = (handle: string) => call(checkRoute.POST, handle, { designMd: SAMPLE_DESIGN_MD })
const ROUTES = { "GET brand": get, "PUT brand": put, "POST brand/check": check }

/** The status and the exact bytes of the body. */
async function answer(response: Response) {
  return { status: response.status, body: await response.text() }
}

const digest = (error: unknown) => String((error as { digest?: unknown })?.digest ?? "")
const notFound = (error: unknown) => digest(error).startsWith("NEXT_HTTP_ERROR_FALLBACK;404")

async function brandRows(teamId: string): Promise<number> {
  const { rows } = await state.client!.query<{ n: number }>(
    "select count(*)::int as n from dashboard.brands where team_id = $1",
    [teamId]
  )
  return rows[0]!.n
}

async function addMember(team: SignInResult, person: SignInResult, role: string) {
  await state.client!.query(
    `insert into organizations.members (team_id, user_id, role_id, created_by)
     select $1, $2, id, $3 from organizations.roles where team_id = $1 and name = $4`,
    [team.teamId, person.userId, team.userId, role]
  )
}

before(async () => {
  state.client = await testDatabase()
  const orgs = createOrganizations({ db: state.client })
  owner = await orgs.signIn("auth0|route-owner")
  member = await orgs.signIn("auth0|route-member")
  viewer = await orgs.signIn("auth0|route-viewer")
  noRead = await orgs.signIn("auth0|route-no-read")
  stranger = await orgs.signIn("auth0|route-stranger")
  await addMember(owner, member, "Member")
  await addMember(owner, viewer, "Viewer")
  // A team's own role that holds no permission at all. Roles are data.
  await state.client.query(
    `insert into organizations.roles (team_id, name, system, created_by) values ($1, 'Guest', false, $2)`,
    [owner.teamId, owner.userId]
  )
  await addMember(owner, noRead, "Guest")
})

after(() => state.client?.close())

beforeEach(() => {
  process.env.DASHBOARD_ENABLED = "true"
  state.subject = null
  state.afterTasks = []
  state.failQuery = null
})

const signIn = (subject: string) => (state.subject = subject)

describe("with the Dashboard turned off", () => {
  for (const [name, route] of Object.entries(ROUTES)) {
    it(`${name} answers 404, even to an Owner`, async () => {
      process.env.DASHBOARD_ENABLED = "false"
      signIn("auth0|route-owner")
      assert.deepEqual(await answer(await route(owner.handle)), { status: 404, body: '{"message":"Not found."}' })
    })
  }

  it("a team page answers 404, even to an Owner", async () => {
    process.env.DASHBOARD_ENABLED = "false"
    signIn("auth0|route-owner")
    await assert.rejects(requireTeam(owner.handle), notFound)
  })

  it("nothing is saved", async () => {
    process.env.DASHBOARD_ENABLED = "false"
    signIn("auth0|route-owner")
    await put(owner.handle)
    assert.equal(await brandRows(owner.teamId), 0)
  })
})

describe("with nobody signed in", () => {
  for (const [name, route] of Object.entries(ROUTES)) {
    it(`${name} answers 401, the same for any handle`, async () => {
      const mine = await answer(await route(owner.handle))
      assert.deepEqual(mine, { status: 401, body: '{"message":"Sign in to continue."}' })
      assert.deepEqual(await answer(await route(MISSING)), mine)
    })
  }

  it("a team page sends them to sign in and back to the same page", async () => {
    await assert.rejects(requireTeam(owner.handle, "/brand"), (error) => {
      const [code, , url] = digest(error).split(";")
      assert.equal(code, "NEXT_REDIRECT")
      assert.equal(url, `/api/auth/login?returnTo=${encodeURIComponent(`/dashboard/${owner.handle}/brand`)}`)
      return true
    })
  })
})

describe("a team the person doesn't belong to", () => {
  for (const [name, route] of Object.entries(ROUTES)) {
    it(`${name} answers byte for byte as a handle that doesn't exist`, async () => {
      signIn("auth0|route-stranger")
      const someoneElses = await answer(await route(owner.handle))
      assert.deepEqual(someoneElses, { status: 404, body: '{"message":"Not found."}' })
      assert.deepEqual(await answer(await route(MISSING)), someoneElses)
    })
  }

  it("its page is a 404, the same as a handle that doesn't exist", async () => {
    signIn("auth0|route-stranger")
    await assert.rejects(requireTeam(owner.handle), notFound)
    await assert.rejects(requireTeam(MISSING), notFound)
  })

  it("nothing is saved to it", async () => {
    signIn("auth0|route-stranger")
    await put(owner.handle)
    assert.equal(await brandRows(owner.teamId), 0)
  })
})

describe("saving the brand", () => {
  for (const [who, subject] of [
    ["a Viewer", "auth0|route-viewer"],
    ["a Member", "auth0|route-member"],
  ] as const) {
    it(`is refused to ${who} with a 403 that says why, and saves nothing`, async () => {
      signIn(subject)
      const response = await put(owner.handle)
      assert.equal(response.status, 403)
      assert.deepEqual(await response.json(), {
        message: `You can't change the brand of ${owner.handle}. Ask an Owner of ${owner.handle} for access.`,
        permission: "presets:write",
      })
      assert.equal(await brandRows(owner.teamId), 0)
    })
  }

  it("works for an Owner", async () => {
    signIn("auth0|route-owner")
    const response = await put(owner.handle)
    assert.equal(response.status, 200)
    assert.equal(await brandRows(owner.teamId), 1)
    await state.client!.query("delete from dashboard.brands where team_id = $1", [owner.teamId])
  })
})

describe("membership opens the team, whatever the role holds", () => {
  it("a member whose role holds no permission still opens their team", async () => {
    signIn("auth0|route-no-read")
    assert.equal((await requireTeam(owner.handle)).id, owner.teamId)
    assert.equal((await get(owner.handle)).status, 200)
  })

  it("but can't save its brand", async () => {
    signIn("auth0|route-no-read")
    assert.equal((await put(owner.handle)).status, 403)
  })
})
