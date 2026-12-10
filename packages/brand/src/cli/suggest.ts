// suggest.mjs --light light.json --params params.json [--overrides overrides.json]
//   →  { dark, notes }

import { parseDarkParams, parseOverrides, suggest } from "../dark.ts"
import { readColors, readJson, required, run } from "./run.ts"

run(["light", "params", "overrides"], ({ light, params, overrides }) =>
  suggest({
    light: readColors(required(light, "light"), "light"),
    params: parseDarkParams(readJson(required(params, "params"))),
    overrides: overrides ? parseOverrides(readJson(overrides)) : {},
  })
)
