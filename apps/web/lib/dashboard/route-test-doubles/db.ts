// Stands in for lib/auth/db.ts in route tests: the same two functions, on the
// test's in-memory Postgres, always as app_user, so row-level security
// applies exactly as it does in the app. Tests only.

import { sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/pglite"
import type { Database } from "@workspace/organizations"
import * as schema from "../../../db/schema.ts"
import type { Db } from "../../brand/store.ts"
import { state } from "./state.ts"

function client() {
  if (!state.client) throw new Error("route test: no database")
  return state.client
}

function maybeFail(text: string) {
  if (state.failQuery?.test(text)) {
    state.failQuery = null
    throw Object.assign(new Error("connection lost"), { code: "57P01" })
  }
}

export function database(): Database {
  return {
    query: (text, params) =>
      client().transaction(async (tx) => {
        maybeFail(text)
        await tx.exec("set local role app_user")
        return tx.query(text, params)
      }) as never,
  }
}

export async function asUser<T>(userId: string, run: (db: Db) => Promise<T>): Promise<T> {
  return drizzle({ client: client(), schema }).transaction(async (tx) => {
    await tx.execute(sql`set local role app_user`)
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
    return run(failing(tx as unknown as Db))
  })
}

// Only inserts can be made to fail, which is what the tests need: an event
// that can't be recorded.
function failing(db: Db): Db {
  return new Proxy(db, {
    get(target, key, receiver) {
      const value = Reflect.get(target, key, receiver)
      if (key !== "insert" || typeof value !== "function") return value
      return (...args: unknown[]) => {
        maybeFail("insert")
        return value.apply(target, args)
      }
    },
  })
}
