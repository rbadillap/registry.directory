// Makes a person the first platform Admin. Run once per environment, by hand,
// after `pnpm db:migrate`, as the database owner. From apps/web:
//
//   pnpm db:first-admin '<auth0 subject>'
//
// The subject is an argument, so no identifier is written into this public
// repository. The person doesn't need to have signed in yet. Running it again,
// or once any Admin exists, changes nothing: later Admins are granted by an
// Admin, never by this script.
//
// It only prints the fixed messages below. An error can hold the database's
// URL, host, user or name, or the subject, so none of it is ever printed.

import pg from "pg";

const subject = process.argv[2];
if (!subject || process.argv.length > 3) {
  console.error("Usage: pnpm db:first-admin '<auth0 subject>'");
  process.exit(2);
}

const url = process.env.DATABASE_OWNER_URL;
if (!url) {
  console.error("DATABASE_OWNER_URL is not set. Run this through `pnpm db:first-admin`, which resolves it with Varlock.");
  process.exit(2);
}

const CLOSE_TIMEOUT_MS = 5_000;

// What to say if it fails now. Once the grant is sent, a failure can't show
// whether it happened.
let failure = "Could not connect to the database. Nothing changed.";
let outcome;
let failed = false;
let client;

try {
  // Inside the try: an invalid URL throws here.
  client = new pg.Client({ connectionString: url });
  // Without a listener, a dropped connection stops the process and prints the
  // original error.
  client.on("error", () => {
    failed = true;
  });
  await client.connect();

  failure = "Could not check whether the organizations tables are there. Nothing changed.";
  const { rows } = await client.query(
    "select to_regprocedure('organizations.grant_first_admin(text)') is not null as ready"
  );
  if (rows[0].ready !== true) {
    failure = "The organizations tables aren't in this database yet. Run `pnpm db:migrate` first.";
    throw new Error("not ready");
  }

  if (!failed) {
    failure =
      "Could not confirm the result: the Admin may or may not have been granted. Check organizations.platform_admins before you run this again.";
    const result = await client.query("select organizations.grant_first_admin($1) as outcome", [subject]);
    outcome = result.rows[0].outcome;
  }
} catch {
  failed = true;
}

if (client && !(await closes(client))) failed = true;

if (failed || (outcome !== "granted" && outcome !== "unchanged")) {
  console.error(failure);
  process.exit(1);
}
console.log(outcome === "granted" ? "Granted the first Admin." : "There's already an Admin. Nothing changed.");

/** Closes the connection. False if that fails or takes too long. It never throws. */
async function closes(connection) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(resolve, CLOSE_TIMEOUT_MS, false);
  });
  try {
    return await Promise.race([connection.end().then(() => true), timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
