// first-admin never says it worked unless the database confirmed it and the
// connection closed cleanly, and it never prints the URL, the user, the
// password, the host, the database or the subject.
//
// It runs the real script in its own process against a fake Postgres server
// on 127.0.0.1, with made-up values only.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { spawn } from "node:child_process"
import { readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { after, describe, it } from "node:test"
import { closedPort, fakePostgres, type Answer } from "./fake-postgres.ts"

const SCRIPT = join(import.meta.dirname, "first-admin.mjs")
const USER = "madeup_user_5a1"
const PASSWORD = "madeup_password_5a2"
const DATABASE = "madeup_db_5a3"
const HOST = "madeup-host-5a4.invalid"
const SUBJECT = "auth0|madeup-subject-5a5"
const MARKERS = [USER, PASSWORD, DATABASE, HOST, SUBJECT, "madeup"]

const url = (port: number | string, host = "127.0.0.1") => `postgresql://${USER}:${PASSWORD}@${host}:${port}/${DATABASE}`

const CONNECT = "Could not connect to the database. Nothing changed."
const CHECK = "Could not check whether the organizations tables are there. Nothing changed."
const MIGRATE = "The organizations tables aren't in this database yet. Run `pnpm db:migrate` first."
const UNSURE =
  "Could not confirm the result: the Admin may or may not have been granted. Check organizations.platform_admins before you run this again."

interface Result {
  code: number | null
  output: string
}

/** Runs the script in its own process, with only the variables it needs. */
function run(databaseUrl: string, script = SCRIPT): Promise<Result> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [script, SUBJECT], {
      cwd: import.meta.dirname,
      env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", DATABASE_OWNER_URL: databaseUrl },
    })
    let output = ""
    child.stdout.on("data", (chunk) => (output += chunk))
    child.stderr.on("data", (chunk) => (output += chunk))
    const timer = setTimeout(() => child.kill("SIGKILL"), 20_000)
    child.on("close", (code) => {
      clearTimeout(timer)
      resolve({ code, output })
    })
  })
}

/** Checks the exit code and the whole output, which must be one known line. */
function expect(result: Result, code: number, line: string) {
  for (const marker of MARKERS) assert.ok(!result.output.includes(marker), `the output has made-up private data`)
  assert.deepEqual({ code: result.code, output: result.output.trim() }, { code, output: line })
}

const READY_SQL = /to_regprocedure/
// The ready check names grant_first_admin too, inside to_regprocedure(), so
// only the call itself counts as the grant.
const GRANT_SQL = /select organizations\.grant_first_admin\(\$1\)/

/** Answers the two queries the script makes. */
function answers(ready: Answer, grant: Answer) {
  return (sql: string): Answer => (READY_SQL.test(sql) ? ready : GRANT_SQL.test(sql) ? grant : { error: { S: "ERROR", C: "42601", M: "unexpected" } })
}

const isReady: Answer = { rows: [{ ready: true }] }
const privateError: Answer = {
  error: {
    S: "ERROR",
    C: "42501",
    M: `${SUBJECT} ${url(5432, HOST)}`,
    D: SUBJECT,
    H: PASSWORD,
    W: DATABASE,
    n: USER,
  },
}

const servers: { close(): Promise<void> }[] = []
after(() => Promise.all(servers.map((server) => server.close())))
async function server(options: Parameters<typeof fakePostgres>[0]) {
  const fake = await fakePostgres(options)
  servers.push(fake)
  return fake
}

describe("first-admin, when it works", () => {
  it("grants the first Admin and says so", async () => {
    const fake = await server({ answer: answers(isReady, { rows: [{ outcome: "granted" }] }) })
    expect(await run(url(fake.port)), 0, "Granted the first Admin.")
  })

  // The grant is confirmed by its own answer, outside any open transaction:
  // the script sends exactly the ready check and the grant, and nothing that
  // opens or ends a transaction, so a drop after the answer can't undo it.
  it("sends the grant on its own, outside any transaction", async () => {
    const fake = await server({ answer: answers(isReady, { rows: [{ outcome: "granted" }] }) })
    expect(await run(url(fake.port)), 0, "Granted the first Admin.")
    assert.equal(fake.queries.length, 2, "it sent other queries")
    assert.match(fake.queries[0]!, READY_SQL)
    assert.match(fake.queries[1]!, GRANT_SQL)
    assert.ok(!fake.queries.some((sql) => /\b(begin|start transaction|commit|rollback|savepoint)\b/i.test(sql)))
  })

  it("changes nothing when there's already an Admin", async () => {
    const fake = await server({ answer: answers(isReady, { rows: [{ outcome: "unchanged" }] }) })
    expect(await run(url(fake.port)), 0, "There's already an Admin. Nothing changed.")
  })

  it("stops before granting when the tables aren't there", async () => {
    const fake = await server({ answer: answers({ rows: [{ ready: false }] }, { rows: [{ outcome: "granted" }] }) })
    expect(await run(url(fake.port)), 1, MIGRATE)
    assert.ok(!fake.queries.some((sql) => GRANT_SQL.test(sql)), "it sent the grant")
  })
})

describe("first-admin, when the connection fails", () => {
  it("says nothing changed for an invalid URL", async () => {
    // Neither can be looked up: one doesn't parse, the other is 127.0.0.1 with
    // a port that can't exist.
    expect(await run(`postgresql://${USER}:${PASSWORD}@[${HOST}/${DATABASE}`), 1, CONNECT)
    expect(await run(url(99999)), 1, CONNECT)
  })

  it("says nothing changed when nothing is listening", async () => {
    expect(await run(url(await closedPort())), 1, CONNECT)
  })

  // An unknown host isn't tested here: looking up any name could send a DNS
  // query over the network, and these tests only connect to 127.0.0.1. The
  // refused connection above covers a server that can't be reached.

  it("says nothing changed when the connection drops before signing in", async () => {
    const fake = await server({ dropAtStart: true, answer: answers(isReady, isReady) })
    expect(await run(url(fake.port)), 1, CONNECT)
  })

  it("says nothing changed when it drops during the first query", async () => {
    const fake = await server({ answer: answers("drop", { rows: [{ outcome: "granted" }] }) })
    expect(await run(url(fake.port)), 1, CHECK)
  })

  it("can't confirm the result when it drops during the grant", async () => {
    const fake = await server({ answer: answers(isReady, "drop") })
    expect(await run(url(fake.port)), 1, UNSURE)
  })

  it("can't confirm the result when the grant fails, and never shows the error", async () => {
    const fake = await server({ answer: answers(isReady, privateError) })
    expect(await run(url(fake.port)), 1, UNSURE)
  })

  it("can't confirm the result when it drops after the grant", async () => {
    const fake = await server({ answer: answers(isReady, { rows: [{ outcome: "granted" }] }) })
    // Drops each connection right after the grant's answer, before the
    // script closes it.
    const original = fake.queries.push.bind(fake.queries)
    fake.queries.push = (...sql: string[]) => {
      const count = original(...sql)
      if (sql.some((text) => GRANT_SQL.test(text))) setTimeout(() => fake.sockets.forEach((s) => s.destroy()), 0)
      return count
    }
    const result = await run(url(fake.port))
    // pg may see the drop as an error, or as the end of a normal close. Either
    // way it must never print anything private. If it can't tell, this test
    // shows which one happened, and that's reported as a known limit.
    for (const marker of MARKERS) assert.ok(!result.output.includes(marker))
    assert.ok(
      (result.code === 1 && result.output.trim() === UNSURE) || (result.code === 0 && result.output.trim() === "Granted the first Admin."),
      `unexpected result: ${result.code}`
    )
  })

  it("can't confirm the result when closing never finishes", async () => {
    const fake = await server({ ignoreTerminate: true, answer: answers(isReady, { rows: [{ outcome: "granted" }] }) })
    expect(await run(url(fake.port)), 1, UNSURE)
  })
})

describe("the tests themselves", () => {
  it("fail if the client's error listener is removed", async () => {
    // Next to the real script, so it finds pg the same way. Deleted afterwards.
    const broken = join(import.meta.dirname, `.first-admin-without-listener-${process.pid}.mjs`)
    try {
      const source = readFileSync(SCRIPT, "utf8")
      const without = source.replace(/  client\.on\("error", \(\) => \{\n    failed = true;\n  \}\);\n/, "")
      assert.notEqual(without, source, "the listener wasn't found")
      writeFileSync(broken, without)
      const fake = await server({ answer: answers(isReady, "drop") })
      const result = await run(url(fake.port), broken)
      assert.notDeepEqual({ code: result.code, output: result.output.trim() }, { code: 1, output: UNSURE })
    } finally {
      rmSync(broken, { force: true })
    }
  })
})
