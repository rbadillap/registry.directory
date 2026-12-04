// A made-up key and certificate for the fake Auth0 server, made when a test
// starts and only trusted by that test's own process. Never committed.
//
// The only program it starts is /usr/bin/openssl, by its full path, with a
// fixed command and a config file it writes itself, so openssl doesn't read
// the system's config. It never reads the Keychain, a certificate store or an
// existing key, adds nothing to them, and never prints the key.

import { strict as assert } from "node:assert"
import { spawnSync } from "node:child_process"
import { chmodSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const OPENSSL = "/usr/bin/openssl"

const CONFIG = `[req]
distinguished_name = name
prompt = no
x509_extensions = extensions

[name]
CN = auth0.madeup-9e1.test

[extensions]
basicConstraints = critical, CA:TRUE
keyUsage = critical, digitalSignature, keyEncipherment, keyCertSign
extendedKeyUsage = serverAuth
subjectAltName = DNS:auth0.madeup-9e1.test
`

export interface TestCertificate {
  folder: string
  /** Path to the certificate, for NODE_EXTRA_CA_CERTS. */
  certificatePath: string
  key: string
  certificate: string
}

/**
 * Makes a new key and a self-signed certificate for the fake Auth0's made-up
 * name only, valid one day. The folder is 700 and the key 600. Nothing is
 * deleted, here or anywhere else.
 */
export function testCertificate(): TestCertificate {
  const folder = mkdtempSync(join(tmpdir(), "fake-auth0-tls-"))
  chmodSync(folder, 0o700)
  const config = join(folder, "openssl.cnf")
  const keyPath = join(folder, "key.pem")
  const certificatePath = join(folder, "certificate.pem")
  writeFileSync(config, CONFIG)

  const result = spawnSync(
    OPENSSL,
    ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-config", config, "-keyout", keyPath, "-out", certificatePath],
    // Nothing from the parent: no HOME, no OPENSSL_CONF, no PATH.
    { cwd: folder, env: {}, encoding: "utf8", timeout: 30_000 }
  )
  // openssl's own output never includes the key. Only the exit code is shown.
  assert.equal(result.status, 0, `openssl couldn't make the test certificate (exit code ${result.status})`)
  chmodSync(keyPath, 0o600)
  assert.equal(statSync(keyPath).mode & 0o777, 0o600, "the key isn't private")
  assert.equal(statSync(folder).mode & 0o777, 0o700, "the folder isn't private")

  return { folder, certificatePath, key: readFileSync(keyPath, "utf8"), certificate: readFileSync(certificatePath, "utf8") }
}
