// Loader hooks for tests that call the Dashboard's real routes and pages in
// plain Node. They're registered after ../auth/test-hooks.mjs and swap only
// three modules, each for a test double in ./route-test-doubles/:
// - lib/auth/auth0.ts: who is signed in comes from the test, not from Auth0;
// - lib/auth/db.ts: the same two functions, on an in-memory Postgres
//   (PGlite) with every migration, always as app_user;
// - next/server: everything is the real module, except after(), which queues
//   its task so the test decides when it runs. Outside a request, Next's own
//   after() refuses to run.
// Everything else is the app's real code: the routes, teamRoute,
// requireTeam, loadTeam, can(), requireCan() and row-level security. Tests
// only.

const DOUBLES = new URL("./route-test-doubles/", import.meta.url)

const SWAPS = [
  [/\/apps\/web\/lib\/auth\/auth0\.ts$/, new URL("auth0.ts", DOUBLES).href],
  [/\/apps\/web\/lib\/auth\/db\.ts$/, new URL("db.ts", DOUBLES).href],
  [/\/node_modules\/next\/server\.js$/, new URL("next-server.ts", DOUBLES).href],
]

export async function resolve(specifier, context, next) {
  const resolved = await next(specifier, context)
  // A double loads the real module it stands in for.
  if (context.parentURL?.startsWith(DOUBLES.href)) return resolved
  for (const [pattern, double] of SWAPS) {
    if (pattern.test(resolved.url)) return { url: double, shortCircuit: true }
  }
  return resolved
}
