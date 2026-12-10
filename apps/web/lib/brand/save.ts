// What Save does, apart from the route, so tests run the same code. The file
// is checked again here: what the browser says about it is never trusted, and
// a file with errors can't be saved. Saving records no event: the saved brand
// already shows what we need.

import { parseDarkChoices, parseOverrides } from "@workspace/brand/dark"
import { checkDesign } from "./check-design.ts"
import { saveBrand, type Db } from "./store.ts"
import type { SavedBrand } from "./types.ts"

/** Why a brand can't be saved, in words that are safe to show the person. */
export class SaveRefused extends Error {
  readonly status: 400 | 422

  constructor(status: 400 | 422, message: string) {
    super(message)
    this.status = status
  }
}

export interface SaveRequest {
  designMd: string
  darkParams: unknown
  darkOverrides: unknown
}

/** Checks what the person sent and returns what to save. Throws SaveRefused. */
export function readSave({ designMd, darkParams, darkOverrides }: SaveRequest) {
  const dark = readDark(darkParams, darkOverrides)
  const result = checkDesign(designMd)
  if (result.status === "unreadable") throw new SaveRefused(422, result.reason)
  const errors = result.findings.filter((f) => f.severity === "error").length
  if (errors > 0) {
    throw new SaveRefused(422, `There ${errors === 1 ? "is 1 thing" : `are ${errors} things`} to fix before saving.`)
  }
  return { designMd, name: result.name, theme: result.theme, ...dark }
}

/** Saves what readSave returned, in the person's own transaction. */
export async function saveDesign(
  db: Db,
  ids: { teamId: string; userId: string },
  brand: ReturnType<typeof readSave>
): Promise<SavedBrand> {
  const { name, ...input } = brand
  const darkParamsSource = await saveBrand(db, { ...ids, ...input })
  return { ...brand, darkParamsSource }
}

function readDark(params: unknown, overrides: unknown) {
  try {
    // Only what was chosen: filling in the defaults here would save them.
    return { darkParams: parseDarkChoices(params ?? {}), darkOverrides: parseOverrides(overrides ?? {}) }
  } catch (error) {
    throw new SaveRefused(400, `The dark mode settings aren't valid: ${(error as Error).message}.`)
  }
}
