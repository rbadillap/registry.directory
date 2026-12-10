// An idle connection that drops must not stop the app, and the log gets one
// fixed line, with at most a listed Postgres code. Never the URL, the user,
// the password, the host or the database.
//
// It loads the real db.ts in its own process, against a fake Postgres server
// on 127.0.0.1, with made-up values only.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { spawn } from "node:child_process"
import { readFileSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { after, describe, it } from "node:test"
import { fakePostgres, sendError, type Answer, type FakePostgres } from "../../db/fake-postgres.ts"

const DB = join(import.meta.dirname, "db.ts")
const USER = "madeup_user_6b1"
const PASSWORD = "madeup_password_6b2"
const DATABASE = "madeup_db_6b3"
const MARKERS = [USER, PASSWORD, DATABASE, "madeup"]
const LINE = "db: an idle connection closed"

const answer = (sql: string): Answer =>
  /current_user/.test(sql) ? { rows: [{ role: "app_user" }] } : { rows: [{ one: "1" }] }

// Next supplies `server-only` itself, and it isn't installed. Outside Next,
// this hook resolves only that name to an empty module. Everything else is the
// real code.
const HOOKS = `export async function resolve(specifier, context, next) {
  return specifier === "server-only" ? { url: "data:text/javascript,", shortCircuit: true } : next(specifier, context)
}`
// Both data: URLs are encoded, the outer one too: otherwise Node decodes the
// inner one's escapes once and the hook's source breaks.
const REGISTER = `data:text/javascript,${encodeURIComponent(
  `import { register } from "node:module"; register(${JSON.stringify(`data:text/javascript,${encodeURIComponent(HOOKS)}`)})`
)}`

// Loads db.ts, runs one query, then waits.
const CHILD = (dbFile: string) => `
const { database } = await import(${JSON.stringify(pathToFileURL(dbFile).href)})
await database().query("select 1 as one")
console.log("QUERIED")
setTimeout(() => console.log("ALIVE"), 1500)
`

interface Result {
  code: number | null
  output: string
}

function run(fake: FakePostgres, drop: (fake: FakePostgres) => void, dbFile = DB): Promise<Result> {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, ["--import", REGISTER, "--input-type=module", "-e", CHILD(dbFile)], {
      cwd: join(import.meta.dirname, "..", ".."),
      env: {
        PATH: process.env.PATH ?? "",
        HOME: process.env.HOME ?? "",
        APP_DATABASE_URL: `postgresql://${USER}:${PASSWORD}@127.0.0.1:${fake.port}/${DATABASE}`,
      },
    })
    let output = ""
    child.stdout.on("data", (chunk) => {
      output += chunk
      if (String(chunk).includes("QUERIED")) setTimeout(() => drop(fake), 100)
    })
    child.stderr.on("data", (chunk) => (output += chunk))
    const timer = setTimeout(() => child.kill("SIGKILL"), 20_000)
    child.on("close", (code) => {
      clearTimeout(timer)
      resolve({ code, output })
    })
  })
}

const dropAll = (fake: FakePostgres) => fake.sockets.forEach((socket) => socket.destroy())
const shutDown = (fake: FakePostgres) =>
  fake.sockets.forEach((socket) => {
    sendError(socket, {
      S: "FATAL",
      C: "57P01",
      M: `terminating connection ${USER} ${DATABASE}`,
      D: PASSWORD,
      H: `postgresql://${USER}:${PASSWORD}@madeup-host.invalid/${DATABASE}`,
    })
    setTimeout(() => socket.destroy(), 20)
  })

const servers: FakePostgres[] = []
after(() => Promise.all(servers.map((server) => server.close())))
async function server() {
  const fake = await fakePostgres({ answer })
  servers.push(fake)
  return fake
}

function expect(result: Result, line: string) {
  for (const marker of MARKERS) assert.ok(!result.output.includes(marker), "the output has made-up private data")
  // The output can only hold made-up data (checked just above), so it's shown
  // to explain a failure.
  assert.equal(result.code, 0, `the process stopped. Its output:\n${result.output}`)
  assert.deepEqual(result.output.trim().split("\n"), ["QUERIED", line, "ALIVE"])
}

describe("the pool", () => {
  it("keeps running when an idle connection drops, with one fixed line", async () => {
    expect(await run(await server(), dropAll), LINE)
  })

  it("keeps only the listed code when the server shuts the connection down", async () => {
    expect(await run(await server(), shutDown), `${LINE} (57P01)`)
  })
})

describe("the pool's listeners", () => {
  it("are exactly one, for errors", () => {
    const source = readFileSync(DB, "utf8")
    assert.equal(source.match(/\.on\(/g)?.length, 1)
    assert.equal(source.match(/created\.on\("error", /g)?.length, 1)
  })
})

describe("the tests themselves", () => {
  it("fail if the pool's error listener is removed", async () => {
    // Next to the real file, so it resolves its imports the same way. Deleted afterwards.
    const broken = join(import.meta.dirname, `.db-without-listener-${process.pid}.ts`)
    try {
      const source = readFileSync(DB, "utf8")
      const without = source.replace(/  created\.on\("error", .*\n/, "")
      assert.notEqual(without, source, "the listener wasn't found")
      writeFileSync(broken, without)
      const result = await run(await server(), dropAll, broken)
      assert.ok(result.code !== 0 || !result.output.includes("ALIVE"), "the process kept running without the listener")
    } finally {
      rmSync(broken, { force: true })
    }
  })
})
