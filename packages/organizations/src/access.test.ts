// signIn() tries another handle only when the database says that exact
// handle is taken, and nothing it throws or logs carries the database's error.
// can() denies on any failure, and a log that fails changes nothing.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { describe, it, mock } from "node:test"
import { createOrganizations, type Database } from "./access.ts"
import { TEAM_PERMISSIONS } from "./permissions.ts"

const SUBJECT = "auth0|madeup-subject-7e1"
const URL = "postgresql://madeup_user:madeup_password_7e2@madeup-host.invalid/madeup_db"
const MARKERS = [SUBJECT, URL, "madeup"]

/** A database error with made-up private data in every field. */
function dbError(code: unknown, constraint: unknown = "teams_handle_key") {
  const error = new Error(`duplicate key value ${URL} teams_handle_key ${SUBJECT}`) as Error & Record<string, unknown>
  Object.assign(error, { code, constraint, detail: SUBJECT, query: URL, params: [SUBJECT], cause: new Error(URL) })
  return error
}

const ROW = { user_id: "u1", team_id: "t1", handle: "team-abcdef", team_created: true }

/** A fake database: each call to sign_in takes the next answer. */
function fakeDb(answers: (Error | "row")[]) {
  let calls = 0
  const db: Database = {
    query: async () => {
      const answer = answers[Math.min(calls, answers.length - 1)]
      calls++
      if (answer === "row") return { rows: [ROW] } as never
      throw answer
    },
  }
  return { db, calls: () => calls }
}

const silent = () => {}

function clean(error: unknown) {
  const e = error as Error & Record<string, unknown>
  assert.equal(e.cause, undefined, "the error keeps a cause")
  const text = `${e.message} ${e.stack} ${JSON.stringify(e)}`
  for (const marker of MARKERS) assert.ok(!text.includes(marker), "the error carries private data")
  return e
}

describe("signIn", () => {
  it("sends the name, and the email only when it's verified, dropping anything unusable", async () => {
    const sent: unknown[][] = []
    const db: Database = {
      query: async (_text, params) => {
        sent.push((params ?? []).slice(2))
        return { rows: [ROW] } as never
      },
    }
    const orgs = createOrganizations({ db, log: silent })
    await orgs.signIn(SUBJECT, {}, { name: "  Made Up  ", email: "madeup@example.invalid", emailVerified: true })
    await orgs.signIn(SUBJECT, {}, { name: "Made Up", email: "madeup@example.invalid", emailVerified: false })
    await orgs.signIn(SUBJECT, {}, { name: "Made Up", email: "madeup@example.invalid", emailVerified: "true" })
    await orgs.signIn(SUBJECT, {}, { name: "x".repeat(201), email: `${"x".repeat(320)}@x`, emailVerified: true })
    await orgs.signIn(SUBJECT, {}, { name: 42, email: ["madeup@example.invalid"], emailVerified: true })
    await orgs.signIn(SUBJECT, {}, { name: "   " })
    await orgs.signIn(SUBJECT)
    assert.deepEqual(sent, [
      ["Made Up", "madeup@example.invalid"],
      ["Made Up", null],
      ["Made Up", null],
      [null, null],
      [null, null],
      [null, null],
      [null, null],
    ])
  })

  it("tries another handle when the handle is taken, by code and exact constraint", async () => {
    const { db, calls } = fakeDb([dbError("23505"), dbError("23505"), "row"])
    const result = await createOrganizations({ db, log: silent }).signIn(SUBJECT)
    assert.equal(result.userId, "u1")
    assert.equal(calls(), 3)
  })

  it("doesn't retry for another constraint, even if the message names the handle's", async () => {
    const { db, calls } = fakeDb([dbError("23505", "users_auth0_subject_key"), "row"])
    await assert.rejects(createOrganizations({ db, log: silent }).signIn(SUBJECT), (error) => {
      const e = clean(error)
      assert.equal(e.message, "Could not record the sign-in")
      assert.equal(e.code, "23505")
      return true
    })
    assert.equal(calls(), 1)
  })

  it("doesn't retry without the code, or for a code that only looks right", async () => {
    for (const code of [undefined, "23502", "AB1CD", 23505]) {
      const { db, calls } = fakeDb([dbError(code), "row"])
      await assert.rejects(createOrganizations({ db, log: silent }).signIn(SUBJECT), (error) => {
        const e = clean(error)
        assert.equal(e.message, "Could not record the sign-in")
        return true
      })
      assert.equal(calls(), 1, String(code))
    }
  })

  it("keeps only a listed code on the error it throws", async () => {
    const { db } = fakeDb([dbError("XX000", "other")])
    await assert.rejects(createOrganizations({ db, log: silent }).signIn(SUBJECT), (error) => {
      assert.equal(clean(error).code, undefined)
      return true
    })
  })

  it("throws the fixed error, with no cause, when it runs out of handles", async () => {
    const { db, calls } = fakeDb([dbError("23505")])
    await assert.rejects(createOrganizations({ db, log: silent }).signIn(SUBJECT), (error) => {
      const e = clean(error)
      assert.equal(e.message, "Could not find a free team handle")
      assert.equal(e.code, undefined)
      return true
    })
    assert.equal(calls(), 8)
  })

  it("treats an error whose fields throw as not taken, and stays clean", async () => {
    const hostile = new Proxy(new Error(URL), {
      get(target, key) {
        if (key === "code" || key === "constraint") throw new Error(URL)
        return Reflect.get(target, key)
      },
    })
    const { db, calls } = fakeDb([hostile as Error, "row"])
    await assert.rejects(createOrganizations({ db, log: silent }).signIn(SUBJECT), (error) => {
      clean(error)
      return true
    })
    assert.equal(calls(), 1)
  })
})

describe("logging", () => {
  it("logs only a fixed message and a listed code, never the error", async () => {
    const calls: unknown[][] = []
    const failing: Database = { query: async () => { throw dbError("57P01") } }
    const orgs = createOrganizations({ db: failing, log: (...args) => void calls.push(args) })
    assert.equal(await orgs.can({ kind: "user", userId: "u1" }, "items:read", { teamId: "t1" }), false)
    assert.equal(await orgs.can({ kind: "user", userId: "u1" }, "madeup-permission", { teamId: "t1" }), false)
    assert.deepEqual(calls, [["organizations: a permission check failed, denying", "57P01"]])
  })

  it("prints the default log as one fixed line", async () => {
    const printed = mock.method(console, "error", () => {})
    try {
      const failing: Database = { query: async () => { throw dbError("08006") } }
      await createOrganizations({ db: failing }).can({ kind: "user", userId: "u1" }, "items:read", { teamId: "t1" })
    } finally {
      printed.mock.restore()
    }
    assert.deepEqual(
      printed.mock.calls.map((call) => call.arguments),
      [["organizations: a permission check failed, denying (08006)"]]
    )
  })

  it("doesn't change access when the log throws, rejects or never settles", async () => {
    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => unhandled.push(reason)
    process.on("unhandledRejection", onUnhandled)
    try {
      const failing: Database = { query: async () => { throw dbError("57P01") } }
      const logs = [
        () => { throw new Error(URL) },
        () => Promise.reject(new Error(URL)),
        () => new Promise(() => {}),
      ]
      for (const log of logs) {
        const orgs = createOrganizations({ db: failing, log })
        assert.equal(await orgs.can({ kind: "user", userId: "u1" }, "items:read", { teamId: "t1" }), false)
        await assert.rejects(orgs.requireCan({ kind: "user", userId: "u1" }, "items:read", { teamId: "t1" }), {
          name: "AccessDenied",
        })
      }
      await new Promise((resolve) => setTimeout(resolve, 20))
    } finally {
      process.off("unhandledRejection", onUnhandled)
    }
    assert.deepEqual(unhandled, [])
  })
})

describe("permissionsIn", () => {
  const USER = { kind: "user", userId: "u1" } as const
  const TEAM = { teamId: "t1", handle: "acme" }

  /** A fake database that records each query and answers with these permissions. */
  function answering(held: string[]) {
    const queries: { text: string; params: unknown[] }[] = []
    const db: Database = {
      query: async (text, params = []) => {
        queries.push({ text, params })
        return { rows: held.map((permission) => ({ permission })) } as never
      },
    }
    return { orgs: createOrganizations({ db, log: silent }), queries }
  }

  it("asks for every team permission in one query, for the person", async () => {
    const { orgs, queries } = answering(["items:read", "presets:write"])
    const held = await orgs.permissionsIn(USER, TEAM)
    assert.deepEqual([...held].sort(), ["items:read", "presets:write"])
    assert.equal(queries.length, 1)
    assert.match(queries[0]!.text, /organizations\.has_permission\(\$1, p, \$3\)/)
    assert.deepEqual(queries[0]!.params, ["t1", [...TEAM_PERMISSIONS], "u1"])
  })

  it("keeps only names it asked about, whatever the database answers", async () => {
    const { orgs } = answering(["items:read", "analytics:read", "madeup-permission"])
    assert.deepEqual([...(await orgs.permissionsIn(USER, TEAM))], ["items:read"])
  })

  it("is empty without an identity or a team, and asks nothing", async () => {
    const { orgs, queries } = answering(["items:read"])
    assert.equal((await orgs.permissionsIn(null, TEAM)).size, 0)
    assert.equal((await orgs.permissionsIn(undefined, TEAM)).size, 0)
    assert.equal((await orgs.permissionsIn(USER, { teamId: "" })).size, 0)
    assert.equal(queries.length, 0)
  })

  it("gives a token only its own team, only its scopes, checked against its creator", async () => {
    const { orgs, queries } = answering(["items:read", "presets:write"])
    const token = {
      kind: "token",
      tokenId: "k1",
      teamId: "t1",
      createdBy: "u9",
      scopes: ["items:read"],
    } as const
    assert.deepEqual([...(await orgs.permissionsIn(token, TEAM))], ["items:read"])
    assert.deepEqual(queries[0]!.params, ["t1", ["items:read"], "u9"])
    assert.equal((await orgs.permissionsIn({ ...token, teamId: "t2" }, TEAM)).size, 0)
    assert.equal((await orgs.permissionsIn({ ...token, scopes: [] }, TEAM)).size, 0)
    assert.equal(queries.length, 1)
  })

  it("is empty when the database fails, and logs only the fixed message and code", async () => {
    const calls: unknown[][] = []
    const failing: Database = { query: async () => { throw dbError("57P01") } }
    const orgs = createOrganizations({ db: failing, log: (...args) => void calls.push(args) })
    assert.equal((await orgs.permissionsIn(USER, TEAM)).size, 0)
    assert.deepEqual(calls, [["organizations: a permission check failed, denying", "57P01"]])
  })
})
