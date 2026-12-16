// Stands in for lib/auth/auth0.ts in route tests: the session is whoever the
// test signed in, and nothing reaches Auth0. Tests only.

import { state } from "./state.ts"

export const DIRECTORY_KEYS: ReadonlySet<string> = new Set()

export function auth0() {
  return {
    async getSession() {
      return state.subject ? { user: { ...state.claims, sub: state.subject } } : null
    },
  }
}
