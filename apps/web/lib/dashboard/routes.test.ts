// The Dashboard's access paths at the HTTP layer: the real routes, teamRoute,
// requireTeam, loadTeam, can() and requireCan(), against an in-memory
// Postgres with every migration, as app_user. Only the session, the database
// connection and Next's after() are test doubles (see route-test-hooks.mjs).
// Each path proves its denials, not only its success.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { register } from "node:module"
import { after, before, beforeEach, describe, it, mock } from "node:test"
import { createOrganizations, type SignInResult } from "@workspace/organizations"
import { testDatabase } from "../../db/test-db.ts"
import { SAMPLE_DESIGN_MD } from "../brand/sample.ts"
import { runAfterTasks, state } from "./route-test-doubles/state.ts"
import { WANTABLE } from "./sections.ts"

register("../auth/test-hooks.mjs", import.meta.url)
register("./route-test-hooks.mjs", import.meta.url)

// Loaded after the hooks, so the app's modules get the doubles.
const brandRoute = await import("../../app/api/dashboard/[handle]/brand/route.ts")
const checkRoute = await import("../../app/api/dashboard/[handle]/brand/check/route.ts")
const wantedRoute = await import("../../app/api/dashboard/[handle]/wanted/route.ts")
const { requireTeam } = await import("./page.ts")
const { loadTeam, teamSections } = await import("./team.ts")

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
const wantItems = (handle: string) => call(wantedRoute.POST, handle, { section: "items", from: "overview" })
const ROUTES = { "GET brand": get, "PUT brand": put, "POST brand/check": check, "POST wanted": wantItems }

async function teamEvents(teamId: string): Promise<number> {
  const { rows } = await state.client!.query<{ n: number }>(
    "select count(*)::int as n from feedback.events where team_id = $1",
    [teamId]
  )
  return rows[0]!.n
}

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
  state.claims = {}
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

describe("a person signed in to Auth0 whose sign-in wasn't recorded", () => {
  async function profileOf(subject: string) {
    const { rows } = await state.client!.query<{ name: string | null; email: string | null }>(
      `select p.name, p.email from organizations.profiles p
       join organizations.users u on u.id = p.user_id where u.auth0_subject = $1`,
      [subject]
    )
    return rows
  }

  it("is recorded on their first request, with the session's name and verified email", async () => {
    signIn("auth0|route-late-verified")
    state.claims = { name: "Made Up Late", email: "late@example.invalid", email_verified: true, picture: "https://example.invalid/x.png" }
    assert.equal((await get(MISSING)).status, 404)
    assert.deepEqual(await profileOf("auth0|route-late-verified"), [{ name: "Made Up Late", email: "late@example.invalid" }])
  })

  it("keeps an unverified email out", async () => {
    signIn("auth0|route-late-unverified")
    state.claims = { name: "Made Up Unverified", email: "unverified@example.invalid", email_verified: false }
    assert.equal((await get(MISSING)).status, 404)
    assert.deepEqual(await profileOf("auth0|route-late-unverified"), [{ name: "Made Up Unverified", email: null }])
  })
})

describe("checking a DESIGN.md", () => {
  for (const [who, subject] of [
    ["a Viewer", "auth0|route-viewer"],
    ["a Member", "auth0|route-member"],
    ["a role with no permission", "auth0|route-no-read"],
  ] as const) {
    it(`is refused to ${who} with a 403 that says why, and nothing runs or is recorded`, async () => {
      signIn(subject)
      const before = await teamEvents(owner.teamId)
      const response = await call(checkRoute.POST as Handler, owner.handle, { designMd: "# Not a design\n" })
      assert.equal(response.status, 403)
      assert.deepEqual(await response.json(), {
        message: `You can't change the brand of ${owner.handle}. Ask an Owner of ${owner.handle} for access.`,
        permission: "presets:write",
      })
      assert.deepEqual(state.afterTasks, [], "something was queued to record")
      await runAfterTasks()
      assert.equal(await teamEvents(owner.teamId), before)
    })
  }

  it("works for an Owner", async () => {
    signIn("auth0|route-owner")
    assert.equal((await check(owner.handle)).status, 200)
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

describe("what each role sees", () => {
  async function seen(subject: string) {
    signIn(subject)
    const team = await loadTeam(owner.handle)
    assert.ok(team)
    return teamSections(team)
  }
  const keys = (sections: { key: string }[]) => sections.map((section) => section.key)

  it("an Owner sees all eight sections, in order, and can create the brand", async () => {
    const sections = await seen("auth0|route-owner")
    assert.deepEqual(keys(sections), [
      "overview",
      "brand",
      "items",
      "agent-rules",
      "connect",
      "activity",
      "members",
      "settings",
    ])
    assert.equal(sections.find((section) => section.key === "brand")?.canAct, true)
  })

  it("a Member sees six, no Activity or Settings, and the brand read-only", async () => {
    const sections = await seen("auth0|route-member")
    assert.deepEqual(keys(sections), ["overview", "brand", "items", "agent-rules", "connect", "members"])
    assert.equal(sections.find((section) => section.key === "brand")?.canAct, false)
  })

  it("a Viewer sees Overview, Brand, Items, Connect and Members", async () => {
    const sections = await seen("auth0|route-viewer")
    assert.deepEqual(keys(sections), ["overview", "brand", "items", "connect", "members"])
    assert.equal(sections.find((section) => section.key === "brand")?.canAct, false)
  })

  it("a role with no permission still sees what membership gives", async () => {
    assert.deepEqual(keys(await seen("auth0|route-no-read")), ["overview", "brand", "members"])
  })

  it("only built sections have a page", async () => {
    for (const section of await seen("auth0|route-owner")) {
      assert.equal(section.href !== null, section.built, section.key)
      if (section.href) assert.ok(section.href.startsWith(`/dashboard/${owner.handle}`))
    }
  })

  it("nothing reaches the client but plain values: no role and no permission names", async () => {
    const text = JSON.stringify(await seen("auth0|route-owner"))
    assert.doesNotMatch(text, /"(Owner|Member|Viewer|Guest)"|[a-z]+:(read|write|save|mark|manage|configure)/)
  })
})

describe("I want this", () => {
  const want = (handle: string, body: unknown) =>
    call(wantedRoute.POST as Handler, handle, body)

  // Events are insert-only, even here, so each test only looks at the ones
  // recorded after it started.
  let earlier = new Set<string>()

  async function allWanted() {
    const { rows } = await state.client!.query<{ id: string; team_id: string | null; subject: string | null; props: unknown }>(
      "select id, team_id, subject, props from feedback.events where name = 'feature_wanted' order by created_at"
    )
    return rows.filter((row) => !earlier.has(row.id))
  }

  async function wanted(teamId: string) {
    return (await allWanted())
      .filter((row) => row.team_id === teamId)
      .map(({ subject, props }) => ({ subject, props }))
  }

  async function clearWanted() {
    earlier = new Set((await allWanted()).map((row) => row.id).concat([...earlier]))
  }

  for (const section of WANTABLE) {
    for (const from of ["overview", "sidebar"] as const) {
      it(`records exactly one event for ${section} from the ${from}, with nothing else`, async () => {
        await clearWanted()
        signIn("auth0|route-owner")
        const response = await want(owner.handle, { section, from })
        assert.deepEqual(await answer(response), { status: 200, body: '{"message":"Noted. Thanks."}' })
        assert.deepEqual(await wanted(owner.teamId), [], "recorded before answering")
        await runAfterTasks()
        const rows = await wanted(owner.teamId)
        assert.equal(rows.length, 1)
        assert.equal(rows[0]!.subject, section)
        assert.deepEqual(rows[0]!.props, { from })
      })
    }
  }

  it("refuses a built section, an unknown one or an unknown place with 400, and records nothing", async () => {
    await clearWanted()
    signIn("auth0|route-owner")
    for (const body of [
      { section: "brand", from: "overview" },
      { section: "overview", from: "overview" },
      { section: "madeup", from: "overview" },
      { section: "Items", from: "overview" },
      { section: ["items"], from: "overview" },
      { from: "overview" },
      { section: "items", from: "email" },
      { section: "items" },
    ]) {
      assert.equal((await want(owner.handle, body)).status, 400, JSON.stringify(body))
    }
    await runAfterTasks()
    assert.deepEqual(await allWanted(), [])
  })

  it("answers 404 for another team's handle and records nothing, even with the person's own team id", async () => {
    await clearWanted()
    signIn("auth0|route-stranger")
    const response = await want(owner.handle, { section: "items", from: "overview", teamId: stranger.teamId })
    assert.deepEqual(await answer(response), { status: 404, body: '{"message":"Not found."}' })
    await runAfterTasks()
    assert.deepEqual(await wanted(owner.teamId), [])
    assert.deepEqual(await wanted(stranger.teamId), [])
  })

  it("records for the team in the URL, ignoring another team's id in the request", async () => {
    await clearWanted()
    signIn("auth0|route-owner")
    await want(owner.handle, { section: "items", from: "overview", teamId: stranger.teamId, team_id: stranger.teamId })
    await runAfterTasks()
    assert.equal((await wanted(owner.teamId)).length, 1)
    assert.deepEqual(await wanted(stranger.teamId), [])
  })

  // Each role can ask only for what it sees. A hidden section, even sent by
  // hand, gets the same 400 as an unknown one.
  for (const [who, subject, visible, hidden] of [
    ["an Owner", "auth0|route-owner", "settings", []],
    ["a Member", "auth0|route-member", "agent-rules", ["activity", "settings"]],
    ["a Viewer", "auth0|route-viewer", "members", ["agent-rules", "activity", "settings"]],
    ["a role with no permission", "auth0|route-no-read", "members", ["items", "connect", "agent-rules"]],
  ] as const) {
    it(`lets ${who} ask only for a section they see`, async () => {
      await clearWanted()
      signIn(subject)
      assert.equal((await want(owner.handle, { section: visible, from: "sidebar" })).status, 200)
      for (const section of hidden) {
        assert.deepEqual(await answer(await want(owner.handle, { section, from: "overview" })), {
          status: 400,
          body: '{"message":"That isn\'t a section you can ask for."}',
        }, section)
      }
      await runAfterTasks()
      assert.deepEqual(await wanted(owner.teamId), [{ subject: visible, props: { from: "sidebar" } }])
    })
  }

  it("stores nothing about the person", async () => {
    await clearWanted()
    signIn("auth0|route-member")
    await want(owner.handle, { section: "items", from: "overview", email: "madeup@example.invalid", note: "free text" })
    await runAfterTasks()
    const ids = (await allWanted()).map((row) => row.id)
    assert.equal(ids.length, 1)
    const { rows } = await state.client!.query("select * from feedback.events where id = $1", [ids[0]])
    const text = JSON.stringify(rows)
    for (const marker of [member.userId, "auth0|route-member", "madeup@example.invalid", "free text"]) {
      assert.ok(!text.includes(marker), "the event carries something about the person")
    }
  })

  it("answers the same when the record fails, and logs only a fixed line", async () => {
    await clearWanted()
    signIn("auth0|route-owner")
    const printed = mock.method(console, "error", () => {})
    try {
      const response = await want(owner.handle, { section: "items", from: "overview" })
      assert.deepEqual(await answer(response), { status: 200, body: '{"message":"Noted. Thanks."}' })
      state.failQuery = /insert/
      await runAfterTasks()
    } finally {
      printed.mock.restore()
    }
    assert.deepEqual(
      printed.mock.calls.map((c) => c.arguments),
      [['feedback: could not record "feature_wanted" (57P01)']]
    )
    assert.deepEqual(await wanted(owner.teamId), [])
  })
})
