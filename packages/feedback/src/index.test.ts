// Recording must never break what the person was doing, and an event has no
// place for who they are.
//
// Run with: pnpm --filter @workspace/feedback test

import { strict as assert } from "node:assert"
import { spawnSync } from "node:child_process"
import { describe, it } from "node:test"
import { createFeedback, type FeedbackEvent } from "./index.ts"

const MARKER = "MARKER5K8W"

describe("track", () => {
  it("writes the event, and only what an event holds", async () => {
    const written: FeedbackEvent[] = []
    const feedback = createFeedback({ store: { write: async (event) => void written.push(event) } })
    const extra = { teamId: "team", props: { errors: 2 }, userId: "someone" }
    await feedback.track("upload_checked", extra)
    await feedback.track("install", { subject: "button" })
    assert.deepEqual(written, [
      { kind: "track", name: "upload_checked", subject: null, teamId: "team", props: { errors: 2 } },
      { kind: "track", name: "install", subject: "button", teamId: null, props: {} },
    ])
  })

  it("logs a failure instead of throwing, even one thrown right away", async () => {
    const failures: (() => Promise<void>)[] = [
      () => Promise.reject(new Error("down")),
      () => {
        throw new Error("down")
      },
    ]
    for (const write of failures) {
      const logged: string[] = []
      const feedback = createFeedback({ store: { write }, log: (message) => logged.push(message) })
      await feedback.track("upload_checked")
      assert.deepEqual(logged, ['feedback: could not record "upload_checked"'])
    }
  })
})

describe("a log that fails", () => {
  // In another process, so nothing printed and no unhandled rejection can be missed.
  const run = (log: string) => {
    const code = `
import { createFeedback } from ${JSON.stringify(new URL("./index.ts", import.meta.url).href)}
process.on("unhandledRejection", () => console.log("UNHANDLED"))
const store = { write: () => Promise.reject(new Error("${MARKER} in the store's error")) }
const feedback = createFeedback({ store${log ? `, log: ${log}` : ""} })
const result = await Promise.race([
  feedback.track("upload_checked").then(() => "resolved"),
  new Promise((done) => setTimeout(() => done("still waiting"), 1000)),
])
console.log(result)
await new Promise((done) => setTimeout(done, 50))
`
    const { stdout, stderr, status } = spawnSync(process.execPath, ["--input-type=module", "-e", code], {
      encoding: "utf8",
    })
    assert.equal(status, 0, stderr)
    return { stdout, stderr }
  }

  const logs: Record<string, string> = {
    "throws": `(message, error) => { throw new Error("${MARKER} " + message, { cause: error }) }`,
    "returns a rejected promise": `(message, error) => Promise.reject(new Error("${MARKER} " + message, { cause: error }))`,
    "never settles": `() => new Promise(() => {})`,
  }
  for (const [name, log] of Object.entries(logs)) {
    it(`leaves track resolved, with nothing unhandled or printed: a log that ${name}`, () => {
      const { stdout, stderr } = run(log)
      assert.equal(stdout, "resolved\n")
      assert.equal(stderr, "")
      assert.ok(!(stdout + stderr).includes(MARKER))
    })
  }

  it("by default prints only our fixed message, never the store's error", () => {
    const { stdout, stderr } = run("")
    assert.equal(stdout, "resolved\n")
    assert.equal(stderr, 'feedback: could not record "upload_checked"\n')
    assert.ok(!(stdout + stderr).includes(MARKER))
  })
})
