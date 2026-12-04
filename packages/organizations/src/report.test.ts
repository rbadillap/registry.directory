// A log only ever gets a fixed message and Postgres's own error code. If the
// log fails, nothing changes for the caller.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { describe, it, mock } from "node:test"
import { LOGGED_CODES, logFailure, report, safeCode } from "./report.ts"

const URL = "postgresql://madeup_user:madeup_password_8d2@madeup-host.invalid:5432/madeup_db"
const SUBJECT = "auth0|madeup-subject-3f9"

/** An error with made-up private data in every field a driver can set. */
function privateError(code: unknown = "42501") {
  const error = new Error(`${URL} ${SUBJECT}`) as Error & Record<string, unknown>
  Object.assign(error, {
    code,
    detail: SUBJECT,
    hint: URL,
    where: SUBJECT,
    query: `select '${SUBJECT}'`,
    params: [SUBJECT, URL],
    constraint: SUBJECT,
    cause: new Error(URL),
  })
  error.stack = `${URL}\n${SUBJECT}`
  return error
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

describe("safeCode", () => {
  it("keeps only the listed Postgres codes", () => {
    for (const code of Object.keys(LOGGED_CODES)) assert.equal(safeCode(privateError(code)), code)
  })

  it("drops anything else, and never throws", () => {
    const codes = [
      URL, SUBJECT, "ECONNREFUSED", "ENOTFOUND", "abcde", "ABCDE", "2350", "235055", " 23505", "23505 ",
      "XX000", "23502", "22001", "toString", "__proto__", "constructor", 23505, null, {},
    ]
    for (const code of codes) assert.equal(safeCode(privateError(code)), undefined, String(code))
    // Not through privateError(), whose default code is 42501.
    assert.equal(safeCode(Object.assign(new Error(URL), { code: undefined })), undefined)
    for (const error of [null, undefined, URL, 42, Symbol("x")]) assert.equal(safeCode(error), undefined)
    const hostile = Object.defineProperty({}, "code", {
      get() {
        throw new Error(URL)
      },
    })
    assert.equal(safeCode(hostile), undefined)
    assert.equal(safeCode(new Proxy({}, { get: () => { throw new Error(URL) } })), undefined)
  })

  it("drops a made-up code that looks valid", () => {
    assert.equal(safeCode({ code: "AB1CD" }), undefined)
  })

  it("explains each listed code", () => {
    for (const [code, why] of Object.entries(LOGGED_CODES)) {
      assert.match(code, /^[0-9A-Z]{5}$/)
      assert.ok(why.length > 0, code)
    }
  })
})

describe("logFailure", () => {
  it("prints the fixed message and, at most, the code", () => {
    const printed = mock.method(console, "error", () => {})
    try {
      logFailure("db: a fixed message", "57P01")
      logFailure("db: a fixed message")
    } finally {
      printed.mock.restore()
    }
    assert.deepEqual(
      printed.mock.calls.map((call) => call.arguments),
      [["db: a fixed message (57P01)"], ["db: a fixed message"]]
    )
  })
})

describe("report", () => {
  it("gives the log only the message and the safe code", () => {
    const calls: unknown[][] = []
    report((...args) => void calls.push(args), "organizations: a fixed message", privateError())
    report((...args) => void calls.push(args), "organizations: a fixed message", privateError(URL))
    assert.deepEqual(calls, [
      ["organizations: a fixed message", "42501"],
      ["organizations: a fixed message", undefined],
    ])
    assert.doesNotMatch(JSON.stringify(calls), /madeup/)
  })

  it("never throws or leaves a rejection when the log fails", async () => {
    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => unhandled.push(reason)
    process.on("unhandledRejection", onUnhandled)
    try {
      report(() => {
        throw new Error(URL)
      }, "x", privateError())
      report(() => Promise.reject(new Error(URL)), "x", privateError())
      report(() => new Promise(() => {}), "x", privateError())
      report(() => ({ then: () => { throw new Error(URL) } }), "x", privateError())
      await settle()
    } finally {
      process.off("unhandledRejection", onUnhandled)
    }
    assert.deepEqual(unhandled, [])
  })

  it("doesn't wait for the log", () => {
    let finished = false
    report(() => new Promise<void>((resolve) => setTimeout(() => {
      finished = true
      resolve()
    }, 50)), "x", null)
    assert.equal(finished, false)
  })
})
