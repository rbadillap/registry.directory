// Whose turn it is among the home's collections, and where each row inside a
// tile sits after so many turns. Kept apart from the components so the
// arithmetic can be tested without a browser.

/**
 * How many steps a tile has taken after so many turns. One tile moves per
 * turn, in order, so there is never more than one thing moving.
 */
export function stepOf(index: number, turns: number, tiles: number): number {
  return Math.floor((turns + tiles - 1 - index) / tiles)
}

/**
 * The slot a row is in: 0 is the top of the window, and the last one waits
 * above it, on its way out. A row only ever crosses the window upwards.
 */
export function slotOf(index: number, step: number, rows: number): number {
  return (((index - step) % rows) + rows) % rows
}
