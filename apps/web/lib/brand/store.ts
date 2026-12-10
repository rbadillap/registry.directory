// Reads and writes a team's brand. Every function takes a database that's
// already inside a signed-in person's transaction (see asUser), so row-level
// security decides what they can see and change.

import { eq } from "drizzle-orm"
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core"
import {
  parseDarkChoices,
  parseOverrides,
  sameChoices,
  sameOverrides,
  type DarkChoices,
  type DarkOverrides,
} from "@workspace/brand/dark"
import type { LightTheme } from "@workspace/brand/theme"
import type { FeedbackEvent } from "@workspace/feedback"
import * as schema from "../../db/schema.ts"
import type { DarkParamsSource } from "./types.ts"

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>

export interface Team {
  id: string
  handle: string
}

/** The team with this handle, or null when there isn't one the person can see. */
export async function findTeam(db: Db, handle: string): Promise<Team | null> {
  const [team] = await db
    .select({ id: schema.teams.id, handle: schema.teams.handle })
    .from(schema.teams)
    .where(eq(schema.teams.handle, handle))
  return team ?? null
}

/** The person's teams, oldest first. */
export async function listTeams(db: Db): Promise<Team[]> {
  return db
    .select({ id: schema.teams.id, handle: schema.teams.handle })
    .from(schema.teams)
    .orderBy(schema.teams.createdAt, schema.teams.id)
}

export interface StoredBrand {
  designMd: string
  theme: LightTheme
  /** Only the values someone chose. The rest follow the defaults. */
  darkParams: DarkChoices
  darkParamsSource: DarkParamsSource
  darkOverrides: DarkOverrides
}

export async function getBrand(db: Db, teamId: string): Promise<StoredBrand | null> {
  const [row] = await db.select().from(schema.brands).where(eq(schema.brands.teamId, teamId))
  if (!row) return null
  return {
    designMd: row.designMd,
    theme: row.lightTheme as LightTheme,
    darkParams: parseDarkChoices(row.darkParams),
    darkParamsSource: row.darkParamsSource,
    darkOverrides: parseOverrides(row.darkOverrides),
  }
}

/**
 * Who chose the dark mode: nobody, the person's agent, or the person. Choosing
 * a value that matches the default is still a choice. What an agent chose
 * stays the agent's until the person changes it.
 */
export function darkSource(
  choices: DarkChoices,
  overrides: DarkOverrides,
  previous: StoredBrand | null
): DarkParamsSource {
  if (sameChoices(choices, {}) && Object.keys(overrides).length === 0) return "default"
  const unchanged =
    previous !== null &&
    sameChoices(choices, previous.darkParams) &&
    sameOverrides(overrides, previous.darkOverrides)
  return unchanged && previous.darkParamsSource === "agent" ? "agent" : "yours"
}

export interface BrandInput {
  teamId: string
  userId: string
  designMd: string
  theme: LightTheme
  /** Only the values someone chose, never the defaults filled in. */
  darkParams: DarkChoices
  darkOverrides: DarkOverrides
}

/** Creates the team's brand, or replaces it. Returns who chose its dark mode. */
export async function saveBrand(db: Db, input: BrandInput): Promise<DarkParamsSource> {
  const previous = await getBrand(db, input.teamId)
  const source = darkSource(input.darkParams, input.darkOverrides, previous)
  const values = {
    designMd: input.designMd,
    lightTheme: input.theme,
    darkParams: input.darkParams,
    darkParamsSource: source,
    darkOverrides: input.darkOverrides,
  }
  await db
    .insert(schema.brands)
    .values({ ...values, teamId: input.teamId, createdBy: input.userId })
    .onConflictDoUpdate({ target: schema.brands.teamId, set: values })
  return source
}

/** Writes one feedback event. The table has no column for who. */
export async function writeEvent(db: Db, event: FeedbackEvent): Promise<void> {
  await db.insert(schema.events).values({
    teamId: event.teamId,
    kind: event.kind,
    name: event.name,
    subject: event.subject,
    props: event.props,
  })
}
