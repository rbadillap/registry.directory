// Which variables each command hands to what it starts. The app must never get
// the database owner's URL or the indexer's secrets.
//
// It runs the real commands from package.json, word for word, with Varlock, on
// two kinds of schema:
// - made-up ones, with only the real names and tags, where every variable has a
//   value to look for;
// - the real text (comments, decorators, types and plain values), because
//   Varlock can refuse a file over a comment. Each resolver is replaced with a
//   made-up value, and nothing runs if one is left.
//
// No resolver or plugin ever runs. `next`, `drizzle-kit` and `node` are
// stand-ins that report which names they and a child process got. PATH is one
// folder with those, Varlock and links to the system programs listed below,
// so `op`, `security`, `vercel` and `gh` can't be found by name.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { spawnSync } from "node:child_process"
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, describe, it } from "node:test"

const WEB = join(import.meta.dirname, "..")
const OWNER = "DATABASE_OWNER_URL"

// The only system programs the commands get by name, each with its reason.
// Adding one needs the Release Engineer's and the coordinator's OK.
const SYSTEM_PROGRAMS: Record<string, string> = {
  // dev:dashboard starts with `env -u DATABASE_OWNER_URL`.
  env: "/usr/bin/env",
  // The fake programs are shell scripts, and a command can start a shell by
  // name. The test itself starts it by its full path.
  sh: "/bin/sh",
}

// Programs that read credentials. The test checks that PATH can't find them,
// and never starts them. A full path still isn't blocked.
const CREDENTIAL_PROGRAMS = ["op", "security", "vercel", "gh"]

// Everything the app gets. Adding a name here means the app needs it.
const APP = [
  "APP_BASE_URL",
  "APP_DATABASE_URL",
  "AUTH0_CLIENT_ID",
  "AUTH0_CLIENT_SECRET",
  "AUTH0_DOMAIN",
  "AUTH0_SECRET",
  "DASHBOARD_ENABLED",
  "NEXT_PUBLIC_AFFILIATES_ENABLED",
  "NEXT_PUBLIC_FEEDBACK_ENABLED",
]

interface Variable {
  name: string
  tags: string[]
}

/** Only the names and tags of a schema's variables. Values are never kept. */
function readSchema(path: string): Variable[] {
  const [, body] = readFileSync(join(WEB, path), "utf8").split(/^# ---$/m)
  assert.ok(body, `${path} has no "# ---" after its header`)
  const variables: Variable[] = []
  let tags: string[] = []
  for (const line of body.split("\n")) {
    const name = line.match(/^([A-Z][A-Z0-9_]*)=/)?.[1]
    if (name) {
      variables.push({ name, tags })
      tags = []
    } else if (line.startsWith("#")) {
      // Only a line of decorators counts, not a comment that mentions one.
      if (/^#\s*@/.test(line)) {
        tags.push(...[...line.matchAll(/@tag\(([^)]*)\)/g)].flatMap((m) => m[1]!.split(/[\s,]+/)))
      }
    } else if (line.trim() === "") {
      tags = []
    } else {
      // The line itself could hold a value, so it isn't printed.
      assert.fail(`${path} has a line this test can't read`)
    }
  }
  return variables
}

const appSchema = readSchema(".env.schema")
const ownerSchema = readSchema("db/.env.schema")
const { scripts } = JSON.parse(readFileSync(join(WEB, "package.json"), "utf8")) as {
  scripts: Record<string, string>
}

const fake = (name: string) => `made-up-${name.toLowerCase().replaceAll("_", "-")}-7f3a`

function fakeSchema(variables: Variable[]): string {
  const lines = variables.flatMap(({ name, tags }) => [
    "# @sensitive",
    ...tags.map((tag) => `# @tag(${tag})`),
    `${name}=${fake(name)}`,
    "",
  ])
  return ["# @defaultRequired=false @defaultSensitive=false", "# ---", ...lines].join("\n")
}

/**
 * A schema's real text, safe to give Varlock: no plugin, and a made-up value
 * for each resolver. Throws, without printing the line, if it finds anything
 * else it can't be sure about.
 */
function withoutResolvers(text: string): string {
  return text
    .split("\n")
    .filter((line) => !/^#\s*@(plugin|initOp)\([^()]*\)$/.test(line))
    .map((line, index) => {
      const refuse = (why: string) => assert.fail(`line ${index + 1} without the plugin lines: ${why}`)
      if (line === "") return line
      if (line.startsWith("#")) {
        // Varlock can read a comment as a decorator, and a decorator can call
        // a function. The only call allowed is the tag's.
        const calls = [...line.matchAll(/([\w-]+)\(/g)].map((match) => match[1])
        if (calls.some((name) => name !== "tag")) refuse("a comment calls a function")
        if (/\$|@(plugin|initOp|import)\b/.test(line)) refuse("a comment has a reference or a plugin")
        return line
      }
      const [, name, value] = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/) ?? []
      if (name === undefined || value === undefined) return refuse("it isn't a variable or a comment")
      if (/^[A-Za-z]\w*\(.*\)$/.test(value)) return `${name}=${fake(name)}`
      // Nothing that could be a call, a reference, a quote or a second line.
      if (!/^[\w.:/-]*$/.test(value)) refuse("its value isn't plain")
      return line
    })
    .join("\n")
}

interface Schemas {
  app: string
  owner: string
  /** Values to look for anywhere in the environment. The other variables are found by name. */
  values: Record<string, string>
}

const valuesFor = (names: string[]) => Object.fromEntries(names.map((name) => [name, fake(name)]))

function madeUpSchemas(extra: Variable[] = []): Schemas {
  const app = [...appSchema, ...extra]
  return {
    app: fakeSchema(app),
    owner: fakeSchema(ownerSchema),
    values: valuesFor([...app, ...ownerSchema].map(({ name }) => name)),
  }
}

function realSchemas(): Schemas {
  const read = (path: string) => withoutResolvers(readFileSync(join(WEB, path), "utf8"))
  const [app, owner] = [read(".env.schema"), read("db/.env.schema")]
  // A plain value such as "true" can be anywhere, so only the made-up ones are
  // looked for by value.
  const replaced = [...appSchema, ...ownerSchema]
    .map(({ name }) => name)
    .filter((name) => `${app}\n${owner}`.split("\n").includes(`${name}=${fake(name)}`))
  return { app, owner, values: valuesFor(replaced) }
}

const folders: string[] = []
after(() => folders.forEach((folder) => rmSync(folder, { recursive: true, force: true })))

interface Received {
  process: string[]
  child: string[]
}

interface RunOptions {
  schemas?: Schemas
  /** Variables the shell already has. */
  shell?: string[]
}

/** Runs a command in a temporary project. Returns which names reached the program and its child. */
function run(command: string, { schemas = madeUpSchemas(), shell = [] }: RunOptions = {}): Received {
  const folder = mkdtempSync(join(tmpdir(), "env-schema-"))
  folders.push(folder)
  const bin = join(folder, "bin")
  mkdirSync(join(folder, "db"))
  mkdirSync(bin)
  writeFileSync(join(folder, ".env.schema"), schemas.app)
  writeFileSync(join(folder, "db/.env.schema"), schemas.owner)

  const inSchemas = [...appSchema, ...ownerSchema].map(({ name }) => name)
  const names = [...new Set([...inSchemas, ...Object.keys(schemas.values)])].sort()
  // Looks for each value anywhere in the environment, also inside base64 such
  // as Varlock's own variables, and prints only names.
  writeFileSync(
    join(folder, "probe.cjs"),
    `const values = ${JSON.stringify(schemas.values)}
const found = () => {
  const all = Object.values(process.env)
  const text = [...all, ...all.map((v) => Buffer.from(v, "base64").toString("latin1"))].join("\\n")
  const names = ${JSON.stringify(names)}.filter((name) => name in process.env || (name in values && text.includes(values[name])))
  return "__VARLOCK_ENV" in process.env ? [...names, "__VARLOCK_ENV"] : names
}
// Which credential programs PATH would find. Only looks for the files, and
// never starts them.
const reachable = () => {
  const { existsSync } = require("node:fs")
  const { join } = require("node:path")
  const dirs = (process.env.PATH ?? "").split(":")
  return ${JSON.stringify(CREDENTIAL_PROGRAMS)}.filter((name) => dirs.some((dir) => existsSync(join(dir, name))))
}
if (process.argv[2] === "child") {
  process.stdout.write(JSON.stringify(found()))
} else {
  const child = require("node:child_process").spawnSync(process.execPath, [__filename, "child"], { encoding: "utf8" })
  console.log("RECEIVED " + JSON.stringify({ process: found(), child: JSON.parse(child.stdout) }))
  console.log("REACHABLE " + JSON.stringify(reachable()))
}`
  )

  const script = (name: string, line: string) => {
    writeFileSync(join(bin, name), `#!/bin/sh\n${line}\n`)
    chmodSync(join(bin, name), 0o755)
  }
  const varlock = join(WEB, "node_modules/varlock/bin/cli.js")
  script("varlock", `exec "${process.execPath}" "${varlock}" "$@"`)
  for (const name of ["next", "drizzle-kit", "node"]) {
    script(name, `exec "${process.execPath}" "${join(folder, "probe.cjs")}"`)
  }
  for (const [name, target] of Object.entries(SYSTEM_PROGRAMS)) symlinkSync(target, join(bin, name))

  // PATH is only this folder: the fake programs and the system programs the
  // commands need. If Varlock needs another one, the test fails.
  const result = spawnSync("/bin/sh", ["-c", command], {
    cwd: folder,
    encoding: "utf8",
    timeout: 60_000,
    env: {
      PATH: bin,
      HOME: folder,
      NODE_ENV: "test",
      VARLOCK_TELEMETRY_DISABLED: "true",
      ...Object.fromEntries(shell.map((name) => [name, fake(name)])),
    },
  })
  const line = result.stdout.match(/^RECEIVED (.*)$/m)?.[1]
  // Varlock's own output can include values, so it's left out of the message.
  assert.ok(line, `the command didn't start its program (exit code ${result.status})`)
  const reachable = result.stdout.match(/^REACHABLE (.*)$/m)?.[1]
  assert.deepEqual(reachable && JSON.parse(reachable), [], "a credential program can be found by name")
  return JSON.parse(line) as Received
}

const both = (names: string[]): Received => ({ process: names, child: names })

function scriptFor(name: string): string {
  const command = scripts[name]
  assert.ok(command, `package.json has no "${name}" script`)
  return command
}

describe("the schema files", () => {
  it("keep the owner's URL in its own file, and nothing else there", () => {
    assert.deepEqual(ownerSchema, [{ name: OWNER, tags: [] }])
    assert.ok(!appSchema.some(({ name }) => name === OWNER), `${OWNER} is in the app's schema`)
  })

  it("tag exactly the variables the app needs", () => {
    const tagged = appSchema.filter(({ tags }) => tags.includes("app")).map(({ name }) => name)
    assert.deepEqual(tagged.sort(), APP)
  })
})

describe("pnpm dev:dashboard", () => {
  it("gives the app and its child exactly the app's variables", () => {
    assert.deepEqual(run(scriptFor("dev:dashboard")), both(APP))
  })

  it("removes an owner URL the shell already has", () => {
    assert.deepEqual(run(scriptFor("dev:dashboard"), { shell: [OWNER] }), both(APP))
  })

  it("keeps out a new variable that has no tag", () => {
    const schemas = madeUpSchemas([{ name: "NEW_SECRET", tags: [] }])
    assert.deepEqual(run(scriptFor("dev:dashboard"), { schemas }), both(APP))
  })

  it("never passes on the owner's URL, even if someone drops the filter", () => {
    const command = scriptFor("dev:dashboard")
    const unfiltered = command.replace(/ --filter\s+\S+/, "")
    assert.notEqual(unfiltered, command, "dev:dashboard has no --filter")
    const received = run(unfiltered, { shell: [OWNER] })
    // The other secrets do get through, so the filter is doing its job.
    assert.ok(received.process.includes("GITHUB_TOKEN"))
    assert.ok(![...received.process, ...received.child].includes(OWNER))
  })
})

describe("varlock run in apps/web, without a filter", () => {
  it("doesn't load the owner's URL", () => {
    const received = run("varlock run -- next dev")
    assert.ok(received.process.includes("GITHUB_TOKEN"))
    assert.ok(![...received.process, ...received.child].includes(OWNER))
  })
})

describe("the database commands", () => {
  for (const name of ["db:migrate", "db:first-admin"]) {
    it(`${name} gets the owner's URL and nothing else from the schemas`, () => {
      assert.deepEqual(run(scriptFor(name)), both([OWNER]))
    })
  }
})

describe("the real text of the schemas", () => {
  // Empty in the schema, so Varlock doesn't pass them on.
  const EMPTY = ["NEXT_PUBLIC_FEEDBACK_ENABLED", "SUBMISSION_SECRET"]
  const withValue = (names: string[]) => names.filter((name) => !EMPTY.includes(name)).sort()
  // `pnpm index` doesn't use --inject vars, so it also gets Varlock's own.
  const INDEX = [...withValue(appSchema.map(({ name }) => name)), "__VARLOCK_ENV"]

  const expected: Record<string, { clean: string[]; ownerInShell: string[] }> = {
    "dev:dashboard": { clean: withValue(APP), ownerInShell: withValue(APP) },
    // Only dev:dashboard removes what the shell already has.
    index: { clean: INDEX, ownerInShell: [...INDEX, OWNER] },
    "db:migrate": { clean: [OWNER], ownerInShell: [OWNER] },
    "db:first-admin": { clean: [OWNER], ownerInShell: [OWNER] },
  }
  const sorted = ({ process, child }: Received): Received => ({ process: process.sort(), child: child.sort() })

  for (const [name, { clean, ownerInShell }] of Object.entries(expected)) {
    it(`starts ${name}, with only its variables`, () => {
      const received = run(scriptFor(name), { schemas: realSchemas() })
      assert.deepEqual(sorted(received), both([...clean].sort()))
    })

    it(`starts ${name} when the shell already has the owner's URL`, () => {
      const received = run(scriptFor(name), { schemas: realSchemas(), shell: [OWNER] })
      assert.deepEqual(sorted(received), both([...ownerInShell].sort()))
    })
  }

  it("doesn't pass on an empty variable, even a tagged one", () => {
    const { app } = realSchemas()
    for (const name of EMPTY) assert.ok(app.split("\n").includes(`${name}=`), `${name} isn't empty anymore`)
    const { process, child } = run(scriptFor("dev:dashboard"), { schemas: realSchemas() })
    for (const name of EMPTY) assert.ok(![...process, ...child].includes(name), name)
  })

  it("has no comment that only looks like a decorator", () => {
    const decorators = /^#(\s+@\w+(=[\w-]+|\([^()]*\))?)+\s*$/
    for (const path of [".env.schema", "db/.env.schema"]) {
      readFileSync(join(WEB, path), "utf8").split("\n").forEach((line, index) => {
        if (/^#\s*@/.test(line)) assert.ok(decorators.test(line), `${path}:${index + 1} starts like a decorator`)
      })
    }
  })
})

describe("replacing the resolvers", () => {
  it("makes up their values, and drops the plugin", () => {
    const text = [
      "# @plugin(@varlock/1password-plugin)",
      "# @initOp(allowAppAuth=true)",
      "# A comment",
      "# @tag(app)",
      "A_SECRET=op(op://vault/item/field, allowMissing=true)",
      "A_TOKEN=exec(`some command | jq -r .token`)",
      "PLAIN=http://localhost:3000",
      "EMPTY=",
    ]
    assert.deepEqual(withoutResolvers(text.join("\n")).split("\n"), [
      "# A comment",
      "# @tag(app)",
      `A_SECRET=${fake("A_SECRET")}`,
      `A_TOKEN=${fake("A_TOKEN")}`,
      "PLAIN=http://localhost:3000",
      "EMPTY=",
    ])
  })

  const unsafe: Record<string, string> = {
    "a resolver over several lines": "A=op(\n  MARKER\n)",
    "a resolver with a comment after it": "A=op(MARKER) # note",
    "a shell command": "A=$(MARKER)",
    "a reference": "A=${MARKER}",
    "a quoted value": 'A="exec(MARKER)"',
    "backticks": "A=`MARKER`",
    "a value with spaces": "A=MARKER exec(x)",
    "export": "export A=MARKER",
    "a name in lowercase": "a=MARKER",
    "an indented line": "  A=MARKER",
    "a resolver in a decorator": "# @required=exec(MARKER)",
    "a resolver after other decorators": "# @sensitive @type=url @example=op(MARKER)",
    "a reference in a decorator": "# @required=$MARKER",
    "an import": "# @import(./MARKER)",
    "another plugin on the same line": "# @plugin(a) @plugin(MARKER)",
    "Windows line endings": "A=MARKER\r",
  }
  for (const [name, text] of Object.entries(unsafe)) {
    it(`refuses ${name}, without printing it`, () => {
      assert.throws(
        () => withoutResolvers(text),
        (error: Error) => !`${error.message}${error.stack}`.includes("MARKER")
      )
    })
  }
})
