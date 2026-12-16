// What a route test controls, shared by the test and the doubles that
// ../route-test-hooks.mjs loads in place of the real modules. Tests only.

import type { PGlite } from "@electric-sql/pglite"

export interface RouteTestState {
  /** The in-memory database every query goes to. */
  client: PGlite | null
  /** The Auth0 subject of whoever is signed in, or null for nobody. */
  subject: string | null
  /** Other ID token claims in the session, such as name and email. */
  claims: Record<string, unknown>
  /** Tasks passed to after(), in order, until the test runs them. */
  afterTasks: Array<() => unknown>
  /** When set, the next query that matches it fails, as a dropped database would. */
  failQuery: RegExp | null
}

const KEY = Symbol.for("registry.directory/route-test-state")
const global = globalThis as unknown as Record<symbol, RouteTestState | undefined>

export const state: RouteTestState = (global[KEY] ??= {
  client: null,
  subject: null,
  claims: {},
  afterTasks: [],
  failQuery: null,
})

/** Runs everything after() queued, the way Next does once the response is sent. */
export async function runAfterTasks(): Promise<void> {
  const tasks = state.afterTasks.splice(0)
  for (const task of tasks) await task()
}
