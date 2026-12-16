// The sections table and the "I want this" button: who sees what follows
// the permissions held, only sections that aren't built can be asked for,
// and the words are exactly the ones agreed.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { readFileSync } from "node:fs"
import { describe, it } from "node:test"
import { TEAM_PERMISSIONS, type TeamPermission } from "@workspace/organizations"
import { isWantable, SECTIONS, visibleSections, WANTABLE, WANT_FROM } from "./sections.ts"

const source = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8")
const keys = (held: TeamPermission[]) => visibleSections("acme", new Set(held)).map((section) => section.key)

describe("sections", () => {
  it("come in the agreed order", () => {
    assert.deepEqual(
      SECTIONS.map((section) => section.label),
      ["Overview", "Brand", "Items", "Agent rules", "Connect", "Activity", "Members", "Settings"]
    )
  })

  it("each need a permission that exists, or only membership", () => {
    for (const section of SECTIONS) {
      if (section.see !== "member") for (const p of section.see) assert.ok(TEAM_PERMISSIONS.includes(p), p)
      if ("act" in section) assert.ok(TEAM_PERMISSIONS.includes(section.act), section.act)
    }
  })

  it("follow the permissions held, never a role", () => {
    assert.deepEqual(keys([]), ["overview", "brand", "members"])
    assert.deepEqual(keys(["items:read"]), ["overview", "brand", "items", "connect", "members"])
    assert.deepEqual(keys(["rules:read"]), ["overview", "brand", "agent-rules", "members"])
    assert.deepEqual(keys(["activity:read"]), ["overview", "brand", "activity", "members"])
    assert.deepEqual(keys(["settings:write"]), ["overview", "brand", "members", "settings"])
    assert.deepEqual(keys(["feedback:configure"]), ["overview", "brand", "members", "settings"])
    assert.equal(keys([...TEAM_PERMISSIONS]).length, 8)
  })

  it("follow the default roles", () => {
    const owner = keys([...TEAM_PERMISSIONS])
    const member = keys(["items:read", "items:save", "items:mark", "rules:read", "rules:write", "tokens:create"])
    const viewer = keys(["items:read"])
    assert.deepEqual(owner, ["overview", "brand", "items", "agent-rules", "connect", "activity", "members", "settings"])
    assert.deepEqual(member, ["overview", "brand", "items", "agent-rules", "connect", "members"])
    assert.deepEqual(viewer, ["overview", "brand", "items", "connect", "members"])
  })

  it("offer the quick action only with its permission", () => {
    const brand = (held: TeamPermission[]) =>
      visibleSections("acme", new Set(held)).find((section) => section.key === "brand")!
    assert.equal(brand(["presets:write"]).canAct, true)
    assert.equal(brand(["items:read", "rules:write"]).canAct, false)
    for (const section of visibleSections("acme", new Set(TEAM_PERMISSIONS))) {
      if (!section.built) assert.equal(section.canAct, false, section.key)
    }
  })
})

describe("I want this", () => {
  it("can only be asked for sections that aren't built", () => {
    assert.deepEqual([...WANTABLE], ["items", "agent-rules", "connect", "activity", "members", "settings"])
    for (const section of SECTIONS) assert.equal(isWantable(section.key), !section.built, section.key)
    for (const value of ["Items", "items ", "", null, undefined, 1, ["items"], { key: "items" }]) {
      assert.equal(isWantable(value), false, JSON.stringify(value))
    }
    assert.deepEqual([...WANT_FROM], ["overview", "sidebar"])
  })

  it("appears only for sections that aren't built, in the sidebar and the Overview", () => {
    const sidebar = source("../../components/dashboard/dashboard-sidebar.tsx")
    assert.match(sidebar, /const next = sections\.filter\(\(section\) => !section\.built\)/)
    assert.equal(sidebar.match(/<WantButton /g)?.length, 1)
    assert.match(sidebar, /next\.map\(\(\{ key, label \}\) => \{[\s\S]*?<WantButton [^>]*from="sidebar"/)

    const overview = source("../../app/dashboard/[handle]/page.tsx")
    assert.match(overview, /const next = sections\.filter\(\(section\) => !section\.built\)/)
    assert.equal(overview.match(/<WantButton /g)?.length, 1)
    assert.match(overview, /function ComingNext[\s\S]*<WantButton [^>]*from="overview"/)
    assert.match(overview, /next\.map\(\(section\) => \(\s*<ComingNext /)
  })

  it("says exactly the agreed words, and nothing about when or how to be told", () => {
    const button = source("../../components/dashboard/want-button.tsx")
    assert.match(button, /export const WANT_LABEL = "I want this"\n/)
    assert.match(button, /export const WANT_NOTED = "Noted\. Thanks\."\n/)
    const route = source("../../app/api/dashboard/[handle]/wanted/route.ts")
    assert.match(route, /json\(\{ message: "Noted\. Thanks\." \}\)/)

    const shown = [
      button,
      source("../../components/dashboard/dashboard-sidebar.tsx"),
      source("../../app/dashboard/[handle]/page.tsx"),
      ...SECTIONS.map((section) => `${section.label} ${"phrase" in section ? section.phrase : ""} ${section.line}`),
    ].join("\n")
    assert.doesNotMatch(shown, /\bsoon\b|e-?mail|notify|\b20\d\d\b|\b(january|february|march|april|may|june|july|august|september|october|november|december|Q[1-4])\b/i)
  })

  it("keeps nothing in the browser and records no views or hovers", () => {
    const button = source("../../components/dashboard/want-button.tsx")
    assert.doesNotMatch(button, /localStorage|sessionStorage|indexedDB|document\.cookie|onMouse|onPointer|onFocus|useEffect/)
    assert.equal(button.match(/fetch\(/g)?.length, 1)
    assert.match(button, /onClick=\{want\}/)
  })

  it("is recorded as feature_wanted with the section and where it came from, and nothing else", () => {
    const route = source("../../app/api/dashboard/[handle]/wanted/route.ts")
    assert.equal(route.match(/track\(/g)?.length, 1)
    assert.match(route, /track\(context, "feature_wanted", \{ from: from as WantFrom \}, section\)/)
  })
})
