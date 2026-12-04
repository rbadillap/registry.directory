// A fake Postgres server for tests: just enough of the protocol for `pg` to
// connect, run a query and get rows or an error, and for a test to drop the
// connection at a chosen moment. It only listens on 127.0.0.1, on a port the
// system picks, and never stores anything.
//
// It's not a database. Each test says how to answer each query.

import { once } from "node:events"
import { createServer, type Server, type Socket } from "node:net"

export type Answer =
  | { rows: Record<string, string | boolean | null>[] }
  | { error: Record<string, string> }
  | "drop"
  | "hang"

export interface FakeOptions {
  /** How to answer a query, by its text. */
  answer: (sql: string) => Answer
  /** Drop each connection right after the client starts it, before signing in. */
  dropAtStart?: boolean
  /** Never finish closing: the client's Terminate is ignored. */
  ignoreTerminate?: boolean
}

export interface FakePostgres {
  port: number
  /** The open connections, to drop one on purpose. */
  sockets: Set<Socket>
  /** Every query it got, by its text. */
  queries: string[]
  close(): Promise<void>
}

const message = (type: string, body: Buffer) => {
  const head = Buffer.alloc(5)
  head.write(type, 0, "latin1")
  head.writeInt32BE(body.length + 4, 1)
  return Buffer.concat([head, body])
}
const cstring = (text: string) => Buffer.from(`${text}\0`, "utf8")
const int16 = (n: number) => {
  const b = Buffer.alloc(2)
  b.writeInt16BE(n)
  return b
}
const int32 = (n: number) => {
  const b = Buffer.alloc(4)
  b.writeInt32BE(n)
  return b
}

const AUTH_OK = message("R", int32(0))
const READY = message("Z", Buffer.from("I"))

function rowsReply(rows: Record<string, string | boolean | null>[]): Buffer {
  const columns = Object.keys(rows[0] ?? {})
  const description = message(
    "T",
    Buffer.concat([
      int16(columns.length),
      ...columns.map((name) => {
        const isBool = typeof rows[0]![name] === "boolean"
        return Buffer.concat([cstring(name), int32(0), int16(0), int32(isBool ? 16 : 25), int16(-1), int32(-1), int16(0)])
      }),
    ])
  )
  const data = rows.map((row) =>
    message(
      "D",
      Buffer.concat([
        int16(columns.length),
        ...columns.map((name) => {
          const value = row[name]
          if (value === null || value === undefined) return int32(-1)
          const text = Buffer.from(typeof value === "boolean" ? (value ? "t" : "f") : value, "utf8")
          return Buffer.concat([int32(text.length), text])
        }),
      ])
    )
  )
  return Buffer.concat([description, ...data, message("C", cstring(`SELECT ${rows.length}`))])
}

/** Sends an error to an open connection, as a server does before it shuts down. */
export function sendError(socket: Socket, fields: Record<string, string>): void {
  socket.write(errorReply(fields))
}

function errorReply(fields: Record<string, string>): Buffer {
  return message("E", Buffer.concat([...Object.entries(fields).map(([key, value]) => Buffer.concat([Buffer.from(key, "latin1"), cstring(value)])), Buffer.from([0])]))
}

export async function fakePostgres(options: FakeOptions): Promise<FakePostgres> {
  const sockets = new Set<Socket>()
  const queries: string[] = []

  // Half-open, so a client that closes its side doesn't close the server's
  // too: that's how ignoreTerminate keeps a close from ever finishing.
  const server: Server = createServer({ allowHalfOpen: true }, (socket) => {
    sockets.add(socket)
    socket.on("close", () => sockets.delete(socket))
    socket.on("error", () => {})
    socket.on("end", () => {
      if (!options.ignoreTerminate) socket.end()
    })
    let buffer = Buffer.alloc(0)
    let started = false
    // Extended protocol: answers wait for Sync.
    let pending: Buffer[] = []
    let failed = false

    const reply = (sql: string, extended: boolean): boolean => {
      queries.push(sql)
      const answer = options.answer(sql)
      if (answer === "drop") {
        socket.destroy()
        return false
      }
      if (answer === "hang") return false
      const out = "rows" in answer ? rowsReply(answer.rows) : errorReply(answer.error)
      if ("error" in answer) failed = true
      if (extended) pending.push(out)
      else socket.write(Buffer.concat([out, READY]))
      return true
    }

    socket.on("data", (chunk) => {
      buffer = Buffer.concat([buffer, chunk])
      while (true) {
        if (!started) {
          if (buffer.length < 8) return
          const length = buffer.readInt32BE(0)
          if (buffer.length < length) return
          buffer = buffer.subarray(length)
          started = true
          if (options.dropAtStart) {
            socket.destroy()
            return
          }
          socket.write(Buffer.concat([AUTH_OK, READY]))
          continue
        }
        if (buffer.length < 5) return
        const type = String.fromCharCode(buffer[0]!)
        const length = buffer.readInt32BE(1)
        if (buffer.length < length + 1) return
        const body = buffer.subarray(5, length + 1)
        buffer = buffer.subarray(length + 1)

        if (type === "Q") {
          if (!reply(body.toString("utf8", 0, body.indexOf(0)), false)) return
        } else if (type === "P") {
          const nameEnd = body.indexOf(0)
          const sql = body.toString("utf8", nameEnd + 1, body.indexOf(0, nameEnd + 1))
          pending.push(message("1", Buffer.alloc(0)))
          failed = false
          if (!reply(sql, true)) return
        } else if (type === "B") {
          if (!failed) pending.splice(pending.length - 1, 0, message("2", Buffer.alloc(0)))
        } else if (type === "S") {
          socket.write(Buffer.concat([...pending, READY]))
          pending = []
          failed = false
        } else if (type === "X") {
          if (options.ignoreTerminate) return
          socket.end()
          return
        }
        // Describe, Execute and Flush need nothing more here.
      }
    })
  })

  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const address = server.address()
  if (!address || typeof address === "string" || address.address !== "127.0.0.1") {
    server.close()
    throw new Error("the fake server isn't on 127.0.0.1")
  }

  return {
    port: address.port,
    sockets,
    queries,
    async close() {
      for (const socket of sockets) socket.destroy()
      server.close()
      await once(server, "close")
    },
  }
}

/** A port on 127.0.0.1 that nothing is listening on, at least right now. */
export async function closedPort(): Promise<number> {
  const server = createServer()
  server.listen(0, "127.0.0.1")
  await once(server, "listening")
  const { port } = server.address() as { port: number }
  server.close()
  await once(server, "close")
  return port
}
