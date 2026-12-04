// Tests only, and only inside middleware-scenarios.ts's own process. Nothing
// the app or middleware.ts loads imports this file.
//
// The Auth0 library refuses an IP address or a port as its domain, so the
// fake Auth0 gets a made-up name that never resolves (.test is reserved).
// This guards the whole process's network:
// - TLS to exactly that name on port 443 goes to the fake Auth0 on 127.0.0.1.
//   The certificate is still checked for that name, with normal verification,
//   against the throwaway CA in NODE_EXTRA_CA_CERTS. Verification is never
//   turned off;
// - every TCP connection, plain or under TLS, only reaches 127.0.0.1 on the
//   fake servers' own ports. Anything else, and any local socket path, fails at
//   once with a fixed message, without connecting;
// - every DNS lookup through dns.lookup or dns.promises.lookup fails at once.
// Each of these is counted, so the test can prove what happened.
//
// Node's fetch (undici, bundled with Node 24) opens its sockets with
// `tls.connect` from node:tls, which this redirects, so it covers the
// library's real fetch and a customFetch alike. TCP is guarded where every
// connection goes through, net.Socket.prototype.connect, which net.connect,
// tls.connect and pg all use.
//
// A worker thread or child process wouldn't have this guard, so starting
// either fails at once, and is counted.
//
// NOT covered: dns.resolve* and dns.Resolver, dgram (UDP), and connections
// made below net.Socket, through native handles. The TCP guard still refuses
// any address a TCP connection would reach.

import childProcess from "node:child_process"
import dns from "node:dns"
import { syncBuiltinESMExports } from "node:module"
import net from "node:net"
import tls from "node:tls"
import workerThreads from "node:worker_threads"

export const FAKE_AUTH0_HOST = "auth0.madeup-9e1.test"
const REFUSED = "network-guard: only the fake servers are allowed"

export interface NetworkCounts {
  /** TLS connections to the fake Auth0's name, sent to the fake. */
  tlsRedirected: number
  /** Any other TLS connection, refused. */
  tlsRefused: number
  /** TCP connections to a fake server's port on 127.0.0.1. */
  tcpAllowed: number
  /** Any other TCP connection or local socket, refused. */
  tcpRefused: number
  /** Calls to dns.lookup or dns.promises.lookup, all refused. */
  dnsLookups: number
  /** Attempts to start a child process or a worker thread, all refused. */
  processesOrWorkers: number
}

/** Sets up the guard. `ports` are the fake servers' ports on 127.0.0.1; the first is the fake Auth0's. */
export function guardNetwork(ports: number[]): NetworkCounts {
  const [auth0Port] = ports
  const counts: NetworkCounts = { tlsRedirected: 0, tlsRefused: 0, tcpAllowed: 0, tcpRefused: 0, dnsLookups: 0, processesOrWorkers: 0 }

  const noProcess = () => {
    counts.processesOrWorkers++
    throw new Error("network-guard: no child processes or worker threads here")
  }
  for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"] as const) {
    ;(childProcess as Record<string, unknown>)[name] = noProcess
  }
  ;(workerThreads as { Worker: unknown }).Worker = function Worker() {
    noProcess()
  }

  ;(dns as { lookup: unknown }).lookup = (...args: unknown[]) => {
    counts.dnsLookups++
    const callback = args.find((arg) => typeof arg === "function") as ((error: Error) => void) | undefined
    process.nextTick(() => callback?.(Object.assign(new Error(REFUSED), { code: "ENOTFOUND" })))
  }
  ;(dns.promises as { lookup: unknown }).lookup = async () => {
    counts.dnsLookups++
    throw Object.assign(new Error(REFUSED), { code: "ENOTFOUND" })
  }

  const originalTls = tls.connect
  ;(tls as { connect: unknown }).connect = (...args: unknown[]) => {
    const options = (typeof args[0] === "object" && args[0] !== null ? args[0] : {}) as tls.ConnectionOptions
    if (options.host === FAKE_AUTH0_HOST && Number(options.port) === 443 && !options.socket) {
      counts.tlsRedirected++
      return originalTls({ ...options, host: "127.0.0.1", port: auth0Port, servername: FAKE_AUTH0_HOST })
    }
    counts.tlsRefused++
    const socket = new tls.TLSSocket(new net.Socket())
    process.nextTick(() => socket.destroy(new Error(REFUSED)))
    return socket
  }

  const originalConnect = net.Socket.prototype.connect
  net.Socket.prototype.connect = function connect(this: net.Socket, ...args: unknown[]) {
    // net.connect passes its normalized arguments as one array.
    const first = Array.isArray(args[0]) ? args[0][0] : args[0]
    const options = (typeof first === "object" && first !== null ? first : { port: first, host: args[1] }) as {
      host?: string
      port?: unknown
      path?: string
    }
    if (!options.path && options.host === "127.0.0.1" && ports.includes(Number(options.port))) {
      counts.tcpAllowed++
      return (originalConnect as (...a: unknown[]) => net.Socket).apply(this, args)
    }
    counts.tcpRefused++
    process.nextTick(() => this.destroy(new Error(REFUSED)))
    return this
  } as typeof net.Socket.prototype.connect

  // So that an ES module importing these built-ins by name gets the guarded
  // versions too, not only code that reads them from the module object.
  syncBuiltinESMExports()
  return counts
}
