import "server-only"
import { Pool } from "pg"
import type { Database } from "@workspace/organizations"
import { logFailure, report } from "@workspace/organizations/report"

// The app connects as app_user, a role without BYPASSRLS, so row-level
// security always applies. It reads only APP_DATABASE_URL: Neon's Vercel
// integration injects DATABASE_URL as the owner, and a generic name invites
// the wrong connection. This code never reads the owner's URL
// (DATABASE_OWNER_URL). Locally, `pnpm dev:dashboard` is what keeps it out of
// the app's environment; other ways of starting the app may not.
const APP_ROLE = "app_user"

let pool: Pool | undefined
let verified: Promise<void> | undefined

// Without a listener, an idle connection that drops stops the process, and Node
// prints the error with the database's user, name, host and port. The pool
// already replaces the connection.
function createPool(connectionString: string): Pool {
  const created = new Pool({ connectionString, max: 5 })
  created.on("error", (error) => report(logFailure, "db: an idle connection closed", error))
  return created
}

async function verifyRole(p: Pool): Promise<void> {
  const { rows } = await p.query<{ role: string }>("select current_user as role")
  if (rows[0]?.role !== APP_ROLE) {
    throw new Error(`APP_DATABASE_URL must connect as ${APP_ROLE}, not ${rows[0]?.role ?? "unknown"}`)
  }
}

export function database(): Database {
  const url = process.env.APP_DATABASE_URL
  if (!url) throw new Error("APP_DATABASE_URL is not set")
  pool ??= createPool(url)
  const p = pool
  return {
    async query(text, params) {
      // Refuse to work at all if the URL is anyone but app_user. A failed
      // check is retried on the next query rather than cached.
      verified ??= verifyRole(p).catch((error) => {
        verified = undefined
        throw error
      })
      await verified
      return p.query(text, params) as never
    },
  }
}
