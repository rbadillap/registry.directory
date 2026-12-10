// Saving and reading a brand through row-level security, as app_user: the
// same queries the app runs, on an in-memory Postgres.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { after, before, describe, it } from "node:test"
import type { PGlite } from "@electric-sql/pglite"
import { sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/pglite"
import { toColor } from "@workspace/brand/color"
import {
  brandHue,
  DEFAULT_DARK_PARAMS,
  parseDarkChoices,
  parseDarkParams,
  parseOverrides,
  suggest,
  type DarkChoices,
} from "@workspace/brand/dark"
import { writeDesignMd } from "@workspace/brand/design"
import { DEFAULT_PRESET, presetTokens } from "@workspace/brand/presets"
import { toLightTheme, type LightTheme } from "@workspace/brand/theme"
import { createFeedback } from "@workspace/feedback"
import { createOrganizations, type SignInResult } from "@workspace/organizations"
import * as schema from "../../db/schema.ts"
import { testDatabase } from "../../db/test-db.ts"
import { safeCode } from "@workspace/organizations/report"
import { queryError } from "../query-error.ts"
import { checkDesign } from "./check-design.ts"
import { SAMPLE_DESIGN_MD } from "./sample.ts"
import { readSave, saveDesign } from "./save.ts"
import { darkSource, findTeam, getBrand, listTeams, saveBrand, writeEvent, type Db } from "./store.ts"
import type { CheckedDesign } from "./types.ts"

let client: PGlite
let owner: SignInResult
let stranger: SignInResult
let viewer: SignInResult

function asUser<T>(userId: string, run: (db: Db) => Promise<T>): Promise<T> {
  return drizzle({ client, schema }).transaction(async (tx) => {
    await tx.execute(sql`set local role app_user`)
    await tx.execute(sql`select set_config('app.user_id', ${userId}, true)`)
    return run(tx)
  })
}

/** The database's own message, which Drizzle wraps in its error. */
async function refused(promise: Promise<unknown>) {
  await assert.rejects(promise, (error: Error) =>
    /row-level security|permission denied/.test(`${error.message} ${(error.cause as Error)?.message}`)
  )
}

const { theme } = checkDesign(SAMPLE_DESIGN_MD) as CheckedDesign

const brand = (team: SignInResult, user: SignInResult) => ({
  teamId: team.teamId,
  userId: user.userId,
  designMd: SAMPLE_DESIGN_MD,
  theme,
  darkParams: {},
  darkOverrides: {},
})

before(async () => {
  client = await testDatabase()
  const orgs = createOrganizations({ db: client })
  owner = await orgs.signIn("auth0|owner")
  stranger = await orgs.signIn("auth0|stranger")
  viewer = await orgs.signIn("auth0|viewer")
  await client.query(
    `insert into organizations.members (team_id, user_id, role_id, created_by)
     select $1, $2, id, $3 from organizations.roles where team_id = $1 and name = 'Viewer'`,
    [owner.teamId, viewer.userId, owner.userId]
  )
})
after(() => client.close())

describe("teams", () => {
  it("are found only by their members", async () => {
    const find = (user: SignInResult) => asUser(user.userId, (db) => findTeam(db, owner.handle))
    assert.equal((await find(owner))?.id, owner.teamId)
    assert.equal((await find(viewer))?.id, owner.teamId)
    assert.equal(await find(stranger), null)
  })

  it("are listed for the person signed in", async () => {
    const teams = await asUser(owner.userId, listTeams)
    assert.deepEqual(teams, [{ id: owner.teamId, handle: owner.handle }])
  })
})

describe("a brand", () => {
  it("is saved and read back exactly, and replaced by the next save", async () => {
    await asUser(owner.userId, (db) => saveBrand(db, brand(owner, owner)))
    const first = await asUser(owner.userId, (db) => getBrand(db, owner.teamId))
    assert.deepEqual(first, {
      designMd: SAMPLE_DESIGN_MD,
      theme,
      darkParams: {},
      darkParamsSource: "default",
      darkOverrides: {},
    })

    const darkParams = { vividness: 1 }
    const darkOverrides = { primary: "#FF00AA" }
    await asUser(owner.userId, (db) =>
      saveBrand(db, { ...brand(owner, owner), designMd: "new", darkParams, darkOverrides })
    )
    const second = await asUser(owner.userId, (db) => getBrand(db, owner.teamId))
    assert.equal(second?.designMd, "new")
    assert.deepEqual(second?.darkParams, darkParams)
    assert.deepEqual(second?.darkOverrides, darkOverrides)
    assert.equal(second?.darkParamsSource, "yours")

    const { rows } = await client.query("select 1 from dashboard.brands")
    assert.equal(rows.length, 1)
  })

  it("can be seen by a Viewer, who can't create or replace it", async () => {
    assert.ok(await asUser(viewer.userId, (db) => getBrand(db, owner.teamId)))
    await refused(asUser(viewer.userId, (db) => saveBrand(db, brand(owner, viewer))))
  })

  it("doesn't exist for anyone outside the team", async () => {
    // It has to exist, or finding nothing would prove nothing.
    assert.ok(await asUser(owner.userId, (db) => getBrand(db, owner.teamId)))
    assert.equal(await asUser(stranger.userId, (db) => getBrand(db, owner.teamId)), null)
    const all = await asUser(stranger.userId, (db) => db.select().from(schema.brands))
    assert.deepEqual(all, [])
    await refused(asUser(stranger.userId, (db) => saveBrand(db, brand(owner, stranger))))
  })
})

describe("what Save keeps of the dark mode", () => {
  const themeFor = (primary: string) =>
    toLightTheme({ colors: { primary }, fonts: {}, rounded: {} })
  const BLUE = themeFor("#0B4F6C")
  const RED = themeFor("#B3261E")
  const GRAY = toLightTheme({ colors: { primary: "#333333", neutral: "#FAFAFA" }, fonts: {}, rounded: {} })

  /** Saves what a browser sends, as the API reads it, and opens the brand again. */
  async function saveAndOpen(lightTheme: LightTheme, darkParams: DarkChoices, darkOverrides = {}) {
    const sent: unknown = JSON.parse(JSON.stringify({ darkParams, darkOverrides }))
    const body = sent as { darkParams: unknown; darkOverrides: unknown }
    await asUser(owner.userId, (db) =>
      saveBrand(db, {
        ...brand(owner, owner),
        theme: lightTheme,
        darkParams: parseDarkChoices(body.darkParams),
        darkOverrides: parseOverrides(body.darkOverrides),
      })
    )
    const { rows } = await client.query<{ dark_params: unknown; dark_params_source: string }>(
      "select dark_params, dark_params_source from dashboard.brands where team_id = $1",
      [owner.teamId]
    )
    const opened = await asUser(owner.userId, (db) => getBrand(db, owner.teamId))
    assert.ok(opened)
    // What's in the table is what opens, with nothing filled in on the way.
    assert.deepEqual(opened.darkParams, rows[0]?.dark_params)
    const { dark } = suggest({
      light: opened.theme.colors,
      params: parseDarkParams(opened.darkParams),
      overrides: opened.darkOverrides,
    })
    return { stored: rows[0]!, opened, gray: toColor(dark.background) }
  }

  const hueOf = (lightTheme: LightTheme) => brandHue(lightTheme.colors)!
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1, `${a} isn't ${b}`)

  it("leaves everything out when nothing was chosen", async () => {
    const { stored, gray } = await saveAndOpen(BLUE, {})
    assert.deepEqual(stored, { dark_params: {}, dark_params_source: "default" })
    near(gray.h, hueOf(BLUE))
  })

  it("keeps a chosen hue, and only that", async () => {
    const { stored, gray } = await saveAndOpen(BLUE, { neutralTint: { hue: 100 } })
    assert.deepEqual(stored, {
      dark_params: { neutralTint: { hue: 100 } },
      dark_params_source: "yours",
    })
    near(gray.h, 100)
  })

  it("never adds a hue next to other choices", async () => {
    const { stored } = await saveAndOpen(BLUE, { vividness: 0.9, neutralTint: { chroma: 0.02 } })
    assert.deepEqual(stored.dark_params, { vividness: 0.9, neutralTint: { chroma: 0.02 } })
  })

  it("follows a new brand color without a saved hue, and keeps a chosen one", async () => {
    assert.ok(Math.abs(hueOf(BLUE) - hueOf(RED)) > 60)

    await saveAndOpen(BLUE, {})
    const followed = await saveAndOpen(RED, {})
    assert.deepEqual(followed.stored.dark_params, {})
    near(followed.gray.h, hueOf(RED))

    await saveAndOpen(BLUE, { neutralTint: { hue: 100 } })
    const kept = await saveAndOpen(RED, { neutralTint: { hue: 100 } })
    assert.deepEqual(kept.stored.dark_params, { neutralTint: { hue: 100 } })
    near(kept.gray.h, 100)
  })

  it("keeps a gray brand's grays neutral without a hue, and tints them with a chosen one", async () => {
    assert.equal(brandHue(GRAY.colors), null)

    const neutral = await saveAndOpen(GRAY, { neutralTint: { chroma: 0.03 } })
    assert.deepEqual(neutral.stored.dark_params, { neutralTint: { chroma: 0.03 } })
    assert.equal(neutral.gray.c, 0)

    const tinted = await saveAndOpen(GRAY, { neutralTint: { hue: 250, chroma: 0.03 } })
    assert.deepEqual(tinted.stored.dark_params, { neutralTint: { hue: 250, chroma: 0.03 } })
    near(tinted.gray.h, 250)
    assert.ok(tinted.gray.c > 0.02)
  })

  it("keeps a choice that's the same as the default, and drops it after a reset", async () => {
    const { vividness } = DEFAULT_DARK_PARAMS
    const chosen = await saveAndOpen(BLUE, { vividness })
    assert.deepEqual(chosen.stored, { dark_params: { vividness }, dark_params_source: "yours" })

    const reset = await saveAndOpen(BLUE, {})
    assert.deepEqual(reset.stored, { dark_params: {}, dark_params_source: "default" })
  })

  it("keeps pinned colors apart from the parameters", async () => {
    const { stored, opened } = await saveAndOpen(BLUE, {}, { primary: "#FF00AA" })
    assert.deepEqual(stored, { dark_params: {}, dark_params_source: "yours" })
    assert.deepEqual(opened.darkOverrides, { primary: "#FF00AA" })
  })
})

describe("darkSource", () => {
  const agent = {
    designMd: "",
    theme,
    darkParams: { vividness: 0.7 },
    darkParamsSource: "agent" as const,
    darkOverrides: {},
  }

  it("is the default until someone chooses something", () => {
    assert.equal(darkSource({}, {}, null), "default")
    assert.equal(darkSource({ vividness: DEFAULT_DARK_PARAMS.vividness }, {}, null), "yours")
    assert.equal(darkSource({}, { primary: "#fff" }, null), "yours")
  })

  it("stays the agent's until the person changes it", () => {
    assert.equal(darkSource({ vividness: 0.7 }, {}, agent), "agent")
    assert.equal(darkSource({ vividness: 0.7 }, { primary: "#fff" }, agent), "yours")
    assert.equal(darkSource({ vividness: 0.8 }, {}, agent), "yours")
    assert.equal(darkSource({}, {}, agent), "default")
  })
})

describe("a save that fails", () => {
  it("has the file in its error, and none of it in what we log", async () => {
    const marker = "MARKER7Q2X"
    const error: unknown = await asUser(viewer.userId, (db) =>
      saveBrand(db, { ...brand(owner, viewer), designMd: `${marker} in a file` })
    ).then(
      () => assert.fail("a Viewer saved a brand"),
      (reason: unknown) => reason
    )
    // This is why the error itself is never logged.
    assert.ok((error as Error).message.includes(marker))
    // What a log gets instead: at most the listed code, from the error Drizzle wrapped.
    assert.equal(safeCode(error), undefined)
    assert.equal(safeCode(queryError(error)), "42501")
  })
})

describe("events", () => {
  const track = (user: SignInResult, teamId: string, log: (message: string) => void) =>
    createFeedback({
      store: { write: (event) => asUser(user.userId, (db) => writeEvent(db, event)) },
      log,
    }).track("upload_checked", { teamId, props: { errors: 1, warnings: 0, rules: ["broken-ref"] } })

  it("keep the team and the counts, with nowhere to put who", async () => {
    await track(viewer, owner.teamId, assert.fail)
    const { rows } = await client.query<Record<string, unknown>>("select * from feedback.events")
    assert.equal(rows.length, 1)
    assert.deepEqual(Object.keys(rows[0]!).sort(), [
      "created_at", "id", "kind", "name", "props", "subject", "team_id",
    ])
    assert.deepEqual(rows[0]!.props, { errors: 1, warnings: 0, rules: ["broken-ref"] })
    assert.ok(!JSON.stringify(rows).includes(viewer.userId))
  })

  it("can't be recorded for someone else's team, and failing doesn't throw", async () => {
    const logged: string[] = []
    await track(stranger, owner.teamId, (message) => logged.push(message))
    assert.equal(logged.length, 1)
  })
})

describe("Save", () => {
  // The four ways a brand starts. A preset and scratch become a DESIGN.md too.
  const starts: Record<string, string> = {
    "a file": SAMPLE_DESIGN_MD.replace("Harbor", "Lighthouse"),
    "the sample": SAMPLE_DESIGN_MD,
    "a preset": writeDesignMd({ name: "Preset", ...presetTokens(DEFAULT_PRESET) }),
    "scratch": writeDesignMd({
      name: "Scratch",
      colors: { primary: "#0B4F6C", tertiary: "#E8834A", neutral: "#FAF9F6" },
      headingFont: "Bricolage Grotesque",
      bodyFont: "Inter",
      radius: "10px",
    }),
  }
  const events = async () => (await client.query("select 1 from feedback.events")).rows.length
  const save = (designMd: string, darkParams: unknown = {}) =>
    asUser(owner.userId, (db) =>
      saveDesign(
        db,
        { teamId: owner.teamId, userId: owner.userId },
        readSave({ designMd, darkParams, darkOverrides: {} })
      )
    )

  for (const [from, designMd] of Object.entries(starts)) {
    it(`records no event, new, replaced or with only its dark mode changed: from ${from}`, async () => {
      await client.query("delete from dashboard.brands")
      const before = await events()

      const created = await save(designMd)
      assert.equal(created.designMd, designMd)
      await save(starts["a file"] === designMd ? starts["the sample"]! : starts["a file"]!)
      await save(designMd)
      const changed = await save(designMd, { vividness: 1 })
      assert.deepEqual(changed.darkParams, { vividness: 1 })

      assert.equal(await events(), before)
    })
  }

  it("refuses a file with errors, and saves nothing", async () => {
    await client.query("delete from dashboard.brands")
    assert.throws(() => readSave({ designMd: SAMPLE_DESIGN_MD.replace("#0B4F6C", "#0B4F6G"), darkParams: {}, darkOverrides: {} }), {
      name: "Error",
      message: "There is 1 thing to fix before saving.",
    })
    const { rows } = await client.query("select 1 from dashboard.brands")
    assert.equal(rows.length, 0)
  })
})
