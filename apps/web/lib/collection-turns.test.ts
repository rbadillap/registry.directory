// Run with: pnpm test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import { slotOf, stepOf } from "./collection-turns.ts"

describe("stepOf", () => {
  it("moves nothing before the first turn", () => {
    for (let tile = 0; tile < 5; tile++) assert.equal(stepOf(tile, 0, 5), 0)
  })

  it("moves exactly one tile per turn, in order", () => {
    for (let turn = 1; turn <= 20; turn++) {
      const moved = [0, 1, 2, 3, 4].filter((tile) => stepOf(tile, turn, 5) !== stepOf(tile, turn - 1, 5))
      assert.deepEqual(moved, [(turn - 1) % 5])
    }
  })
})

describe("slotOf", () => {
  it("fills every slot once, and takes each row up one slot per step", () => {
    for (let step = 0; step < 14; step++) {
      const slots = [0, 1, 2, 3, 4, 5].map((row) => slotOf(row, step, 6))
      assert.deepEqual([...slots].sort(), [0, 1, 2, 3, 4, 5])
      slots.forEach((slot, row) => assert.equal(slotOf(row, step + 1, 6), (slot + 5) % 6))
    }
  })
})
