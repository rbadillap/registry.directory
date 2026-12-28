// The log's first line says whose failure it is: the host groups errors by
// that line, and a person reads it first.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { afterEach, describe, it, mock } from "node:test"
import { ourFailure, registryFailure } from "./failures.ts"

afterEach(() => mock.restoreAll())

function logged(run: () => void): unknown[][] {
  const error = mock.method(console, "error", () => {})
  run()
  return error.mock.calls.map((call) => call.arguments)
}

describe("failures", () => {
  it("says a failure is ours, with the error that caused it", () => {
    const cause = new Error("boom")
    assert.deepEqual(logged(() => ourFailure("feedback: could not save an entry", cause)), [
      ["[ours] feedback: could not save an entry", cause],
    ])
  })

  it("names the registry when the failure is a registry's", () => {
    assert.deepEqual(logged(() => registryFailure("Example", "responded 503")), [
      ["[registry] Example: responded 503"],
    ])
  })
})
