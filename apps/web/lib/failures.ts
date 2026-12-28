// The one way the server records a failure, so that reading the log answers
// the first question by itself: is it ours to fix, or did a registry fail?
//
// Both go to the error log. The host groups errors by their first line, so
// the line starts with whose it is and, for a registry, with its name: each
// registry gets its own group instead of all of them sharing one.
//
// What counts as a failure, and whose it is, is in AGENTS.md.

function record(line: string, error: unknown): void {
  if (error === undefined) console.error(line)
  else console.error(line, error)
}

/**
 * The site didn't do what it promises. `what` is fixed text, "area: what
 * failed". Leave `error` out when it could hold someone's private data.
 */
export function ourFailure(what: string, error?: unknown): void {
  record(`[ours] ${what}`, error)
}

/** A registry in the directory didn't answer, or answered something unusable. */
export function registryFailure(registry: string, what: string, error?: unknown): void {
  record(`[registry] ${registry}: ${what}`, error)
}
