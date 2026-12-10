// The dark-mode skill ships bundled copies of this package. They have to be up
// to date, run on their own, and agree with the code the Dashboard runs.
//
// Run with: pnpm --filter @workspace/brand test

import { strict as assert } from "node:assert"
import { spawnSync } from "node:child_process"
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, describe, it } from "node:test"
import { fileURLToPath } from "node:url"
import { lint } from "@google/design.md/linter"
import { flatten, measure, toHex } from "./color.ts"
import { readRootColors } from "./css.ts"
import { check, DEFAULT_DARK_PARAMS, suggest } from "./dark.ts"
import { readTokens, toLightTheme } from "./theme.ts"

const SKILL = join(import.meta.dirname, "../../../skills/dark-mode/scripts")

const DESIGN = `---
name: Harbor
colors:
  primary: "#0B4F6C"
  on-primary: "#FFFFFF"
  tertiary: "#E8834A"
  neutral: "#F6F4EF"
---
`

// Copied away from the repository, so nothing here can be found by accident.
let dir: string
before(() => {
  dir = mkdtempSync(join(tmpdir(), "dark-mode-"))
  cpSync(SKILL, join(dir, "scripts"), { recursive: true })
})
after(() => rmSync(dir, { recursive: true, force: true }))

function file(name: string, content: unknown): string {
  const path = join(dir, name)
  writeFileSync(path, typeof content === "string" ? content : JSON.stringify(content))
  return path
}

function script(name: string, ...args: string[]) {
  const { stdout, stderr, status } = spawnSync(process.execPath, [join(dir, "scripts", name), ...args], {
    cwd: dir,
    encoding: "utf8",
  })
  return { status, stderr, json: status === 0 ? JSON.parse(stdout) : null }
}

describe("the skill's scripts", () => {
  it("are what build:skill makes today", async () => {
    const builder = new URL("../build-skill.mjs", import.meta.url).href
    const { buildSkill } = (await import(builder)) as { buildSkill: () => Promise<Record<string, string>> }
    const files = await buildSkill()
    assert.deepEqual(readdirSync(SKILL).sort(), Object.keys(files).sort())
    for (const [name, text] of Object.entries(files)) {
      const same = readFileSync(join(SKILL, name), "utf8") === text
      assert.ok(same, `${name} is out of date. Run: pnpm --filter @workspace/brand build:skill`)
    }
  })

  it("never bundle culori's round.js or Cubehelix, in any script", async () => {
    const builder = new URL("../build-skill.mjs", import.meta.url).href
    const { bundleSkill, forbiddenBytes } = (await import(builder)) as {
      bundleSkill: () => Promise<{ metafile: { outputs: Record<string, { inputs: Record<string, { bytesInOutput: number }> }> } }>
      forbiddenBytes: (metafile: unknown) => string[]
    }
    const { metafile } = await bundleSkill()
    assert.equal(Object.keys(metafile.outputs).filter((o) => o.endsWith(".mjs")).length, 3)
    assert.deepEqual(forbiddenBytes(metafile), [])
    // The guard itself catches a file that adds bytes, and ignores one that adds none.
    const culori = "../../node_modules/.pnpm/culori@4.0.2/node_modules/culori/src"
    const fake = {
      outputs: {
        "out/check.mjs": {
          inputs: {
            [`${culori}/round.js`]: { bytesInOutput: 120 },
            [`${culori}/cubehelix/definition.js`]: { bytesInOutput: 0 },
            [`${culori}/cubehelix/convertRgbToCubehelix.js`]: { bytesInOutput: 300 },
          },
        },
      },
    }
    assert.equal(forbiddenBytes(fake).length, 2)
  })

  it("ship every notice: each package Google bundles at its exact version, Ottosson's and format's", () => {
    const notices = readFileSync(join(SKILL, "THIRD_PARTY_LICENSES.txt"), "utf8")
    // Read Google's build here on its own, not through build-skill.mjs.
    const linter = fileURLToPath(import.meta.resolve("@google/design.md/linter"))
    const bundled = new Set(
      [...readFileSync(linter, "utf8").matchAll(/node_modules\/\.bun\/((?:@[^@/]+\/)?[^@/]+)@([^/]+)\//g)].map(
        ([, name, version]) => `${name}@${version}`
      )
    )
    assert.equal(bundled.size, 45)
    const licenses = join(import.meta.dirname, "../licenses/google")
    for (const id of bundled) {
      const at = id.lastIndexOf("@")
      assert.ok(notices.includes(`\n${id.slice(0, at)} ${id.slice(at + 1)}, bundled in @google/design.md 0.4.0\n`), id)
      const text = readFileSync(join(licenses, `${id}.LICENSE`), "utf8").trimEnd()
      assert.ok(notices.includes(text), `${id}'s full license text`)
    }
    // No license text for a package Google no longer bundles.
    assert.deepEqual(readdirSync(licenses).map((f) => f.replace(/\.LICENSE$/, "")).sort(), [...bundled].sort())
    assert.match(notices, /^@google\/design\.md 0\.4\.0 \(Apache-2\.0\)$/m)
    assert.ok(notices.includes("Includes @google/design.md 0.4.0, Copyright 2026 Google LLC, Apache-2.0."))
    assert.match(notices, /\n {33}Apache License\n {27}Version 2\.0, January 2004\n/)
    assert.ok(notices.includes("Copyright (c) 2021 Björn Ottosson"))
    assert.ok(notices.includes("Copyright 2010 - 2013 Sami Samhuri <sami@samhuri.net>"))
    assert.ok(notices.includes("Copyright 2010 - 2014 Sami Samhuri sami@samhuri.net"))
    assert.match(notices, /^culori 4\.0\.2 \(MIT\)$/m)
    // What the Dashboard ships from elsewhere: shadcn's components and presets, and Tailwind's palette.
    for (const [title, file] of [
      ["CSS Color Module Level 4 (W3C Software and Document License)", "w3c-software-and-document-license-2023.txt"],
      ["shadcn/ui (MIT)", "shadcn@3.7.0.LICENSE"],
      ["Tailwind CSS 4.3.3 (MIT)", "tailwindcss@4.3.3.LICENSE"],
    ]) {
      assert.match(notices, new RegExp(`^${title.replace(/[.()/]/g, "\\$&")}$`, "m"))
      const text = readFileSync(join(import.meta.dirname, "../licenses/other", file!), "utf8").trimEnd()
      assert.ok(notices.includes(text), `${file}'s full text`)
    }
    assert.ok(notices.includes("Copyright (c) 2023 shadcn"))
    assert.ok(notices.includes("Copyright (c) Tailwind Labs, Inc."))
    assert.ok(notices.includes("c1ead5c92572ce6e95dc7bb3221feaf2b3aa59a7"))
    // W3C: the statement says "follow, or may be derived from", never "copied", and cites the spec.
    assert.ok(notices.includes("follow, or may be derived from, the sample code in CSS Color Module Level 4"))
    assert.ok(notices.includes("https://www.w3.org/TR/2026/CRD-css-color-4-20261207/"))
    assert.ok(notices.includes("Copyright © 2026 World Wide Web Consortium. https://www.w3.org/copyright/software-license-2023/"))
    assert.ok(notices.includes("W3C® liability, trademark and permissive document license rules apply."))
  })

  it("start light.mjs with Google's notice", () => {
    const light = readFileSync(join(SKILL, "light.mjs"), "utf8")
    assert.ok(light.startsWith("// Includes @google/design.md 0.4.0, Copyright 2026 Google LLC, Apache-2.0.\n"))
    assert.match(light.split("\n")[1]!, /^\/\/ Changed: bundled and minified with other code\. See THIRD_PARTY_LICENSES\.txt\.$/)
  })

  it("go from a DESIGN.md to a checked dark mode, the same as the Dashboard", () => {
    const light = script("light.mjs", "--design", file("DESIGN.md", DESIGN))
    assert.equal(light.status, 0, light.stderr)
    const theme = toLightTheme(readTokens(lint(DESIGN).designSystem))
    assert.deepEqual(light.json.light, theme.colors)
    assert.ok(light.json.derived.includes("border"))
    assert.ok(!light.json.derived.includes("primary"))

    const lightFile = file("light.json", light.json)
    const overrides = { accent: "#123456" }
    const dark = script(
      "suggest.mjs",
      "--light", lightFile,
      "--params", file("params.json", {}),
      "--overrides", file("overrides.json", overrides)
    )
    assert.equal(dark.status, 0, dark.stderr)
    const expected = suggest({ light: theme.colors, params: DEFAULT_DARK_PARAMS, overrides })
    assert.deepEqual(dark.json, expected)

    const checked = script("check.mjs", "--light", lightFile, "--dark", file("dark.json", dark.json))
    assert.equal(checked.status, 0, checked.stderr)
    assert.deepEqual(checked.json.pairs, check({ light: theme.colors, dark: expected.dark }))
  })

  it("read a project's CSS, and work without overrides", () => {
    const css = file("globals.css", ":root { --primary: #0B4F6C; --background: #fff; }")
    const light = script("light.mjs", "--css", css)
    assert.equal(toHex(light.json.light.primary), "#0b4f6c")
    assert.ok(!light.json.derived.includes("background"))
    const dark = script("suggest.mjs", "--light", file("l.json", light.json), "--params", file("p.json", {}))
    assert.equal(dark.status, 0, dark.stderr)
  })

  it("fail with a message and nothing on stdout", () => {
    const light = file("light.json", { light: {} })
    const params = file("params.json", { vividness: 9 })
    const good = file("good.json", script("light.mjs", "--design", file("DESIGN.md", DESIGN)).json)
    const cases: [RegExp, string, ...string[]][] = [
      [/--design DESIGN.md or --css/, "light.mjs"],
      [/Can't read/, "light.mjs", "--design", join(dir, "missing.md")],
      [/no colors we can read/, "light.mjs", "--design", file("prose.md", "# Only prose")],
      [/no --primary or --background/, "light.mjs", "--css", file("empty.css", "a { color: red }")],
      [/--params <file> is required/, "suggest.mjs", "--light", good],
      [/needs a color for light\.background/, "suggest.mjs", "--light", light, "--params", params],
      [/vividness must be a number from 0\.6 to 1/, "suggest.mjs", "--light", good, "--params", params],
      [/isn't valid JSON/, "check.mjs", "--light", file("bad.json", "{"), "--dark", good],
    ]
    for (const [message, name, ...args] of cases) {
      const result = script(name, ...args)
      assert.equal(result.status, 1, `${name} ${args.join(" ")}`)
      assert.match(result.stderr, message)
    }
  })
})

describe("readRootColors", () => {
  it("reads :root, even inside a layer, and follows var()", () => {
    assert.deepEqual(
      readRootColors(`
        @import "tailwindcss";
        /* :root { --primary: red; } */
        @layer base {
          :root, .light { --brand: oklch(0.4 0.08 233); --primary: var(--brand); --radius: 1rem }
        }
        :root { --background: 0 0% 100%; --border: var(--missing); --ring: var(--ring); }
      `),
      { primary: "oklch(0.4 0.08 233)", background: "hsl(0 0% 100%)" }
    )
  })

  it("leaves out what only applies sometimes, or to something else", () => {
    assert.deepEqual(
      readRootColors(`
        :root { --primary: #111111; }
        .dark { --primary: #eeeeee; }
        :root .card { --primary: #222222; }
        @media (prefers-color-scheme: dark) { :root { --primary: #333333; } }
      `),
      { primary: "#111111" }
    )
  })
})

describe("see-through colors", () => {
  it("are measured as they look, not as if they were solid", () => {
    const border = "oklch(1 0 0 / 10%)"
    assert.equal(flatten("#123456", "#ffffff"), "#123456")
    assert.equal(flatten("rgb(255 255 255 / 50%)", "#000000"), "#808080")
    // Solid white on #0a0a0a would be about 20:1.
    const seen = measure(border, "#0a0a0a", "ui")
    assert.ok(seen.wcag < 1.5, `${seen.wcag}`)
    assert.ok(measure("#ffffff", "#0a0a0a", "ui").wcag > 19)
    assert.equal(seen.pass, false)
  })
})
