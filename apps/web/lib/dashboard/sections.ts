// The Dashboard's sections: who sees each one, what it takes to act in it,
// whether it's built, and its words. One table, so the sidebar and the
// Overview always agree, and a decision changes one row.
//
// Who sees a section follows the permission it will need once built, so
// launching it changes nothing about who sees it. What's shown is only a
// hint: every page and every action checks again on the server.

import type { TeamPermission } from "@workspace/organizations"

/** "member" means anyone in the team. Otherwise, any one of these permissions. */
type Audience = "member" | readonly TeamPermission[]

interface Section {
  key: string
  label: string
  /** Under /dashboard/{handle}. Only built sections have a page. */
  path: string
  see: Audience
  /** What the section's quick action needs. */
  act?: TeamPermission
  built: boolean
  /** What a person would say, for blocks and empty states. */
  phrase?: string
  /** One line on what it does, or will do. */
  line: string
}

export const SECTIONS = [
  {
    key: "overview",
    label: "Overview",
    path: "",
    see: "member",
    built: true,
    phrase: "What are we using?",
    line: "Your team's home.",
  },
  {
    key: "brand",
    label: "Brand",
    path: "/brand",
    see: "member",
    act: "presets:write",
    built: true,
    phrase: "This is our look",
    line: "Your brand, in light and dark.",
  },
  {
    key: "items",
    label: "Items",
    path: "/items",
    see: ["items:read"],
    act: "items:save",
    built: false,
    phrase: "What do we have?",
    line: "Every component, theme and design file your team uses, where it comes from and how often it's installed.",
  },
  {
    key: "agent-rules",
    label: "Agent rules",
    path: "/agent-rules",
    see: ["rules:read"],
    act: "rules:write",
    built: false,
    phrase: "Teach my agent",
    line: "Write your team's rules here, and your agent reads them in Claude.",
  },
  {
    key: "connect",
    label: "Connect",
    path: "/connect",
    // Everyone who reads items sees how to connect. tokens:create makes your
    // own tokens; tokens:manage sees and revokes everyone's.
    see: ["items:read"],
    act: "tokens:create",
    built: false,
    phrase: "Connect my agent",
    line: "Connect Claude and the shadcn CLI to your team.",
  },
  {
    key: "activity",
    label: "Activity",
    path: "/activity",
    // Only Owners hold activity:read by default. A team can give it to another
    // role: that's a row in the database, not this table.
    see: ["activity:read"],
    built: false,
    phrase: "What changed?",
    line: "Who did what in your team.",
  },
  {
    key: "members",
    label: "Members",
    path: "/members",
    // Every member sees the list: name, email and role. members:manage
    // invites, removes and changes roles.
    see: "member",
    act: "members:manage",
    built: false,
    phrase: "Bring in my team",
    line: "Who's in, invitations by link, and each person's role.",
  },
  {
    key: "settings",
    label: "Settings",
    path: "/settings",
    see: ["settings:write", "feedback:configure"],
    built: false,
    line: "Your team's handle and settings.",
  },
] as const satisfies readonly Section[]

export type SectionKey = (typeof SECTIONS)[number]["key"]

/** Sections that aren't built yet: the only subjects "I want this" accepts. */
export const WANTABLE = SECTIONS.filter((section) => !section.built).map((section) => section.key) as readonly SectionKey[]

export function isWantable(value: unknown): value is SectionKey {
  return typeof value === "string" && (WANTABLE as readonly string[]).includes(value)
}

/** Where an "I want this" click came from. */
export const WANT_FROM = ["overview", "sidebar"] as const
export type WantFrom = (typeof WANT_FROM)[number]

/** What the client gets: plain values, never a role or a permission. */
export interface SectionView {
  key: SectionKey
  label: string
  /** The page, for a built section; null for one that isn't built. */
  href: string | null
  built: boolean
  /** Whether the person may use the section's quick action. */
  canAct: boolean
  phrase: string | null
  line: string
}

function sees(audience: Audience, held: ReadonlySet<TeamPermission>): boolean {
  return audience === "member" || audience.some((permission) => held.has(permission))
}

/**
 * The sections a member sees, in order, from the permissions they hold.
 * Only call it for someone already known to be a member.
 */
export function visibleSections(handle: string, held: ReadonlySet<TeamPermission>): SectionView[] {
  const home = `/dashboard/${handle}`
  return SECTIONS.filter((section: Section) => sees(section.see, held)).map((section: Section) => ({
    key: section.key as SectionKey,
    label: section.label,
    href: section.built ? `${home}${section.path}` : null,
    built: section.built,
    // Only a built section has a quick action to offer.
    canAct: section.built && section.act ? held.has(section.act) : false,
    phrase: section.phrase ?? null,
    line: section.line,
  }))
}
