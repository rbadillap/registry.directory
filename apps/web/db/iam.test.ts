// Profiles, tokens:create and the default roles: what each person may see and
// do, proved against the database's own rules as app_user. Each test is a
// denial the app relies on even if a check in code goes wrong.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { after, before, describe, it } from "node:test"
import type { PGlite, Transaction } from "@electric-sql/pglite"
import { AccessDenied, createOrganizations, TEAM_PERMISSIONS, type Database, type SignInResult } from "@workspace/organizations"
import { testDatabase } from "./test-db.ts"

let db: PGlite
let app: Database
const silent = () => {}

function asApp(pg: PGlite): Database {
  return {
    query: (text, params) =>
      pg.transaction(async (tx) => {
        await tx.exec("set local role app_user")
        return tx.query(text, params)
      }),
  } as Database
}

function asUser<T>(userId: string | null, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec("set local role app_user")
    if (userId) await tx.query("select set_config('app.user_id', $1, true)", [userId])
    return fn(tx)
  })
}

// A request authenticated only with a token: no person, only its team.
function asToken<T>(teamId: string, fn: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.exec("set local role app_user")
    await tx.query("select set_config('app.token_team_id', $1, true)", [teamId])
    return fn(tx)
  })
}

async function rejects(promise: Promise<unknown>, pattern: RegExp) {
  await assert.rejects(promise, (error: Error) => pattern.test(error.message))
}

const orgs = () => createOrganizations({ db: app, log: silent })

async function join(team: SignInResult, person: SignInResult, role: "Owner" | "Member" | "Viewer") {
  await db.query(
    `insert into organizations.members (team_id, user_id, role_id, created_by)
     select $1, $2, id, $3 from organizations.roles where team_id = $1 and name = $4`,
    [team.teamId, person.userId, team.userId, role]
  )
}

async function leave(team: SignInResult, person: SignInResult) {
  await db.query("delete from organizations.members where team_id = $1 and user_id = $2", [team.teamId, person.userId])
}

async function profilesSeenBy(userId: string, ids: string[]) {
  return asUser(userId, async (tx) =>
    (await tx.query<{ user_id: string }>("select user_id from organizations.profiles where user_id = any($1)", [ids])).rows
  )
}

function newToken(tx: Transaction, team: SignInResult, createdBy: string, scopes: string[]) {
  return tx.query<{ id: string }>(
    `insert into organizations.tokens (team_id, name, secret_hash, scopes, created_by)
     values ($1, 'made up', $2, $3, $4) returning id`,
    [team.teamId, `madeup-hash-${crypto.randomUUID()}`, scopes, createdBy]
  )
}

before(async () => {
  db = await testDatabase()
  app = asApp(db)
})
after(() => db.close())

describe("profiles", () => {
  it("are refreshed on every sign-in, and an unverified email is stored as null", async () => {
    const first = await orgs().signIn("auth0|iam-pat", {}, { name: "Made Up Pat", email: "pat@example.invalid", emailVerified: false })
    const read = async () =>
      (await db.query<{ name: string | null; email: string | null }>(
        "select name, email from organizations.profiles where user_id = $1",
        [first.userId]
      )).rows
    assert.deepEqual(await read(), [{ name: "Made Up Pat", email: null }])

    await orgs().signIn("auth0|iam-pat", {}, { name: "Made Up Pat", email: "pat@example.invalid", emailVerified: true })
    assert.deepEqual(await read(), [{ name: "Made Up Pat", email: "pat@example.invalid" }])

    await orgs().signIn("auth0|iam-pat", {}, { name: "Pat Renamed", email: "pat@example.invalid" })
    assert.deepEqual(await read(), [{ name: "Pat Renamed", email: null }], "an email no longer verified becomes null")
  })

  it("can't be read by someone who shares no team", async () => {
    const a = await orgs().signIn("auth0|iam-alone-a", {}, { name: "Made Up A" })
    const b = await orgs().signIn("auth0|iam-alone-b", {}, { name: "Made Up B" })
    assert.deepEqual(await profilesSeenBy(a.userId, [b.userId]), [])
    assert.deepEqual(await profilesSeenBy(a.userId, [a.userId]), [{ user_id: a.userId }])
  })

  it("disappear for a former teammate once the membership is removed", async () => {
    const owner = await orgs().signIn("auth0|iam-team-owner", {}, { name: "Made Up Owner" })
    const mate = await orgs().signIn("auth0|iam-team-mate", {}, { name: "Made Up Mate" })
    await join(owner, mate, "Member")
    assert.deepEqual(await profilesSeenBy(owner.userId, [mate.userId]), [{ user_id: mate.userId }])
    assert.deepEqual(await profilesSeenBy(mate.userId, [owner.userId]), [{ user_id: owner.userId }])

    await leave(owner, mate)
    assert.deepEqual(await profilesSeenBy(owner.userId, [mate.userId]), [])
    assert.deepEqual(await profilesSeenBy(mate.userId, [owner.userId]), [])
  })

  it("can't be written by the app, not even a person's own", async () => {
    const me = await orgs().signIn("auth0|iam-writer", {}, { name: "Made Up Writer" })
    const other = await orgs().signIn("auth0|iam-written")
    await rejects(asUser(me.userId, (tx) => tx.query("insert into organizations.profiles (user_id, name) values ($1, 'x')", [other.userId])), /permission denied/)
    await rejects(asUser(me.userId, (tx) => tx.query("update organizations.profiles set name = 'x' where user_id = $1", [me.userId])), /permission denied/)
    await rejects(asUser(me.userId, (tx) => tx.query("delete from organizations.profiles where user_id = $1", [me.userId])), /permission denied/)
  })

  it("never show a teammate's Auth0 subject", async () => {
    const owner = await orgs().signIn("auth0|iam-subject-owner")
    const mate = await orgs().signIn("auth0|iam-subject-mate")
    await join(owner, mate, "Viewer")
    const rows = await asUser(owner.userId, async (tx) =>
      (await tx.query("select auth0_subject from organizations.users where id = $1", [mate.userId])).rows
    )
    assert.deepEqual(rows, [])
  })

  it("only change for the person signing in", async () => {
    const a = await orgs().signIn("auth0|iam-only-a", {}, { name: "Made Up Only A", email: "a@example.invalid", emailVerified: true })
    const b = await orgs().signIn("auth0|iam-only-b", {}, { name: "Made Up Only B", email: "b@example.invalid", emailVerified: true })
    await orgs().signIn("auth0|iam-only-a", {}, { name: "Made Up Changed", email: "changed@example.invalid", emailVerified: true })
    const { rows } = await db.query("select name, email from organizations.profiles where user_id = $1", [b.userId])
    assert.deepEqual(rows, [{ name: "Made Up Only B", email: "b@example.invalid" }])
    assert.notEqual(a.userId, b.userId)
  })

  it("can't be read with only a token", async () => {
    const owner = await orgs().signIn("auth0|iam-token-reader", {}, { name: "Made Up Token Reader" })
    const rows = await asToken(owner.teamId, async (tx) => (await tx.query("select * from organizations.profiles")).rows)
    assert.deepEqual(rows, [])
  })

  it("never reach the log when sign-in fails", async () => {
    const logged: unknown[][] = []
    const broken: Database = {
      query: async (_text, params) => {
        throw Object.assign(new Error(`failed with ${JSON.stringify(params)}`), { code: "57P01", detail: JSON.stringify(params) })
      },
    }
    const failing = createOrganizations({ db: broken, log: (...args) => logged.push(args) })
    const thrown = await failing
      .signIn("auth0|iam-log", {}, { name: "Made Up Secret Name", email: "secret@example.invalid", emailVerified: true })
      .catch((error: Error) => error)
    const seen = JSON.stringify([logged, String(thrown), (thrown as Error).message, Object.entries(thrown as object)])
    for (const value of ["Made Up Secret Name", "secret@example.invalid", "auth0|iam-log"]) {
      assert.ok(!seen.includes(value), "a profile value reached the log or the error")
    }
  })
})

describe("tokens:create", () => {
  async function team(prefix: string) {
    const owner = await orgs().signIn(`auth0|${prefix}-owner`)
    const member = await orgs().signIn(`auth0|${prefix}-member`)
    const viewer = await orgs().signIn(`auth0|${prefix}-viewer`)
    await join(owner, member, "Member")
    await join(owner, viewer, "Viewer")
    return { owner, member, viewer, ref: { teamId: owner.teamId, handle: owner.handle } }
  }

  it("is refused to a Viewer, by the database and with a readable 403", async () => {
    const { owner, viewer, ref } = await team("iam-tok-viewer")
    await rejects(asUser(viewer.userId, (tx) => newToken(tx, owner, viewer.userId, ["items:read"])), /row-level security/)
    await assert.rejects(orgs().requireCan({ kind: "user", userId: viewer.userId }, "tokens:create", ref), (error: AccessDenied) => {
      assert.equal(error.status, 403)
      assert.deepEqual(error.toJSON(), {
        message: `You can't create tokens for ${owner.handle}. Ask an Owner of ${owner.handle} for access.`,
        permission: "tokens:create",
      })
      return true
    })
  })

  it("lets a Member create a token within their own permissions, and nothing stronger", async () => {
    const { owner, member } = await team("iam-tok-member")
    const made = await asUser(member.userId, (tx) => newToken(tx, owner, member.userId, ["items:read", "rules:write"]))
    assert.equal(made.rows.length, 1)
    await rejects(asUser(member.userId, (tx) => newToken(tx, owner, member.userId, ["items:read", "presets:write"])), /row-level security/)
    await rejects(asUser(member.userId, (tx) => newToken(tx, owner, owner.userId, ["items:read"])), /row-level security/)
  })

  it("never lets a token carry tokens:create or tokens:manage, not even an Owner's", async () => {
    const { owner } = await team("iam-tok-mint")
    for (const scope of ["tokens:create", "tokens:manage"]) {
      await rejects(asUser(owner.userId, (tx) => newToken(tx, owner, owner.userId, ["items:read", scope])), /tokens_scopes_check/)
      await rejects(newToken(db as unknown as Transaction, owner, owner.userId, [scope]), /tokens_scopes_check/)
    }
  })

  it("lets a Member see and revoke only their own tokens, and tokens:manage everyone's", async () => {
    const { owner, member, viewer } = await team("iam-tok-see")
    const other = await orgs().signIn("auth0|iam-tok-see-member2")
    await join(owner, other, "Member")
    const second = other.userId
    const mine = (await asUser(member.userId, (tx) => newToken(tx, owner, member.userId, ["items:read"]))).rows[0]!.id
    const theirs = (await asUser(second, (tx) => newToken(tx, owner, second, ["items:read"]))).rows[0]!.id

    const visible = (userId: string) =>
      asUser(userId, async (tx) => (await tx.query<{ id: string }>("select id from organizations.tokens where team_id = $1 order by id", [owner.teamId])).rows.map((r) => r.id))
    assert.deepEqual(await visible(member.userId), [mine])
    assert.deepEqual(await visible(viewer.userId), [])
    assert.deepEqual(await visible(owner.userId), [mine, theirs].sort())

    const revoke = (userId: string, id: string) =>
      asUser(userId, async (tx) => (await tx.query("update organizations.tokens set revoked_at = now() where id = $1 returning id", [id])).rows.length)
    assert.equal(await revoke(member.userId, theirs), 0, "a Member revoked someone else's token")
    assert.equal(await revoke(member.userId, mine), 1)
    assert.equal(await revoke(owner.userId, theirs), 1)
  })

  it("keeps a revoked token revoked", async () => {
    const { owner } = await team("iam-tok-revoked")
    const id = (await asUser(owner.userId, (tx) => newToken(tx, owner, owner.userId, ["items:read"]))).rows[0]!.id
    await asUser(owner.userId, (tx) => tx.query("update organizations.tokens set revoked_at = now() where id = $1", [id]))
    await rejects(asUser(owner.userId, (tx) => tx.query("update organizations.tokens set revoked_at = null where id = $1", [id])), /stays revoked/)
    await rejects(asUser(owner.userId, (tx) => tx.query("update organizations.tokens set revoked_at = now() + interval '1 day' where id = $1", [id])), /stays revoked/)
    await rejects(db.query("update organizations.tokens set revoked_at = null where id = $1", [id]), /stays revoked/)
  })

  it("stops working when its creator leaves the team", async () => {
    const { owner, member, ref } = await team("iam-tok-leaves")
    const token = { kind: "token" as const, tokenId: crypto.randomUUID(), teamId: owner.teamId, createdBy: member.userId, scopes: ["items:read"] }
    assert.equal(await orgs().can(token, "items:read", ref), true)
    await leave(owner, member)
    assert.equal(await orgs().can(token, "items:read", ref), false)
    assert.deepEqual([...(await orgs().permissionsIn(token, ref))], [])
  })
})

describe("the default roles", () => {
  it("leave Activity to Owners: a new team's Member doesn't hold activity:read and reads no audit lines", async () => {
    const owner = await orgs().signIn("auth0|iam-act-owner")
    const member = await orgs().signIn("auth0|iam-act-member")
    const viewer = await orgs().signIn("auth0|iam-act-viewer")
    await join(owner, member, "Member")
    await join(owner, viewer, "Viewer")
    const ref = { teamId: owner.teamId, handle: owner.handle }

    // A denial writes an audit line for the team, so there is something to read.
    await orgs().requireCan({ kind: "user", userId: viewer.userId }, "presets:write", ref).catch(() => {})
    const lines = (userId: string) =>
      asUser(userId, async (tx) => (await tx.query("select id from organizations.audit_log where team_id = $1", [owner.teamId])).rows.length)
    assert.ok((await lines(owner.userId)) > 0)
    assert.equal(await lines(member.userId), 0)

    assert.equal(await orgs().can({ kind: "user", userId: member.userId }, "activity:read", ref), false)
    await assert.rejects(orgs().requireCan({ kind: "user", userId: member.userId }, "activity:read", ref), (error: AccessDenied) => error.status === 403)
  })

  it("give a new team's Member tokens:create, and every Owner exactly the team permissions", async () => {
    const owner = await orgs().signIn("auth0|iam-defaults-owner")
    const member = await orgs().signIn("auth0|iam-defaults-member")
    await join(owner, member, "Member")
    const held = await orgs().permissionsIn({ kind: "user", userId: member.userId }, { teamId: owner.teamId })
    assert.deepEqual([...held].sort(), ["items:mark", "items:read", "items:save", "rules:read", "rules:write", "tokens:create"])

    const { rows } = await db.query<{ team_id: string; list: string[] }>(
      `select r.team_id, array_agg(rp.permission order by rp.permission) as list
       from organizations.roles r join organizations.role_permissions rp on rp.role_id = r.id
       where r.system and r.name = 'Owner' group by r.team_id`
    )
    assert.ok(rows.length > 0)
    const every = [...TEAM_PERMISSIONS].sort()
    for (const row of rows) assert.deepEqual(row.list, every, row.team_id)
    const { rows: list } = await db.query<{ list: string[] }>("select organizations.team_permissions() as list")
    assert.deepEqual([...list[0]!.list].sort(), every)
  })
})
