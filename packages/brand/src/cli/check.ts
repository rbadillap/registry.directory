// check.mjs --light light.json --dark dark.json  →  { pairs }

import { check } from "../dark.ts"
import { readColors, required, run } from "./run.ts"

run(["light", "dark"], ({ light, dark }) => ({
  pairs: check({
    light: readColors(required(light, "light"), "light"),
    dark: readColors(required(dark, "dark"), "dark"),
  }),
}))
