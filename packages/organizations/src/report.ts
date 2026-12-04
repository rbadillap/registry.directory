// A database error can hold the query's values, the person's Auth0 subject or
// where the database is, in any of its fields. A log only gets a fixed message
// and, at most, Postgres's own error code.

/** Where failures are reported. It never gets the original error. */
export type Log = (message: string, code?: string) => unknown

/**
 * The only Postgres error codes a log can get: the ones our code decides on,
 * and a few that say what kind of problem it was without saying anything about
 * the data. A new one needs the coordinator's OK.
 */
export const LOGGED_CODES: Readonly<Record<string, string>> = {
  // Decisions our code makes.
  "23505": "unique_violation: signIn() tries another handle",
  "23514": "check_violation: our guards and handle rules refuse a change",
  "42501": "insufficient_privilege: row-level security or a guard denied it",
  P0001: "raise_exception: one of our functions refused",
  // What kind of problem it was.
  "08000": "connection_exception",
  "08001": "sqlclient_unable_to_establish_sqlconnection",
  "08003": "connection_does_not_exist",
  "08004": "sqlserver_rejected_establishment_of_sqlconnection",
  "08006": "connection_failure",
  "28000": "invalid_authorization_specification: the role can't sign in",
  "28P01": "invalid_password",
  "3D000": "invalid_catalog_name: the database doesn't exist",
  "42P01": "undefined_table: the migrations haven't run",
  "42883": "undefined_function: the migrations haven't run",
  "53300": "too_many_connections",
  "57014": "query_canceled: it took too long",
  "57P01": "admin_shutdown: Neon closed an idle connection",
  "57P02": "crash_shutdown",
  "57P03": "cannot_connect_now: the database is starting",
}

/**
 * The error's Postgres code if it's on the list above, or undefined. A code in
 * the right format that isn't listed counts as no code. It never throws.
 */
export function safeCode(error: unknown): string | undefined {
  try {
    const code = (error as { code?: unknown } | null | undefined)?.code
    return typeof code === "string" && Object.hasOwn(LOGGED_CODES, code) ? code : undefined
  } catch {
    return undefined
  }
}

/** The default log. `message` has to be fixed text, never built from a value. */
export function logFailure(message: string, code?: string): void {
  console.error(code ? `${message} (${code})` : message)
}

/**
 * Reports a failure without waiting. If the log throws or rejects, nothing
 * happens: it can't change the caller's answer, and its own error isn't logged
 * because it could hold something private too.
 */
export function report(log: Log, message: string, error: unknown): void {
  try {
    Promise.resolve(log(message, safeCode(error))).catch(() => {})
  } catch {
    // See above.
  }
}
