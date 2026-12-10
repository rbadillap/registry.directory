// Drizzle wraps a failed query's error in its own, and Postgres's code is on
// the error it wraps. report() only reads the error it's given, so callers
// that go through Drizzle hand it this one. Only its listed code is ever logged.

/** The error Drizzle wrapped, if there is one, or the error itself. Never throws. */
export function queryError(error: unknown): unknown {
  try {
    const cause = (error as { cause?: unknown } | null | undefined)?.cause
    return cause !== null && typeof cause === "object" ? cause : error
  } catch {
    return error
  }
}
