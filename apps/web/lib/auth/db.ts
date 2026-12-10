import "server-only"
import { sql } from "drizzle-orm"
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres"
import { Pool } from "pg"
import type { Database } from "@workspace/organizations"
import { logFailure, report } from "@workspace/organizations/report"
// Relative paths, so db.test.ts can load this file in plain Node.
import * as schema from "../../db/schema.ts"
import type { Db } from "../brand/store.ts"

// The app connects as app_user, a role without BYPASSRLS, so row-level
// security always applies. It reads only APP_DATABASE_URL: Neon's Vercel
// integration injects DATABASE_URL as the owner, and a generic name invites
// the wrong connection. This code never reads the owner's URL
// (DATABASE_OWNER_URL). Locally, `pnpm dev:dashboard` is what keeps it out of
// the app's environment; other ways of starting the app may not.
const APP_ROLE = "app_user"

let pool: Pool | undefined
let orm: NodePgDatabase<typeof schema> | undefined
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
  // Fixed text: the role it connected as is never put in the error.
  if (rows[0]?.role !== APP_ROLE) throw new Error(`APP_DATABASE_URL must connect as ${APP_ROLE}`)
}

/** The pool, once we know it connects as app_user. */
async function connect(): Promise<Pool> {
  const url = process.env.APP_DATABASE_URL
  if (!url) throw new Error("APP_DATABASE_URL is not set")
  pool ??= createPool(url)
  const p = pool
  // Refuse to work at all if the URL is anyone but app_user. A failed check
  // is retried on the next query rather than cached.
  verified ??= verifyRole(p).catch((error) => {
    verified = undefined
    throw error
  })
  await verified
  return p
}

export function database(): Database {
  return {
    async query(text, params) {
      return (await connect()).query(text, params) as never
    },
  }
}

/**
 * Runs queries as a signed-in person, in one transaction. Row-level security
 * reads who it is from the transaction, so it can't leak into another request
 * that reuses the connection.
 */
export async function asUser<T>(userId: string, run: (db: Db) => Promise<T>): Promise<T> {
  orm ??= drizzle(await connect(), { schema })
  await connect()
  return orm.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
    return run(tx)
  })
}
