import type { ItemResolution, RegistryViewItem } from "./registry-data"

// Whether anyone can install an item, and if not, why. One answer for every
// surface that shows an item, so a search card and the item's own page never
// say different things about it.
//
// Two sources, in this order:
//   - the probe (`resolution`) decides whether the item is open. What the
//     origin answered is a fact; what an index says about itself is a claim.
//   - the author (`access`, from the item's `meta.access`) says what a closed
//     item asks for. A 401 looks the same for a free login and a paid
//     license, so only the author can tell them apart.
//
// An item with no availability is one the origin served to an anonymous
// request. That is why the other cases are always named: a card with nothing
// on it must mean the item is open, never that nobody knows.

/** What a closed item asks for, as its author declares it. */
export type ItemAccess = "account" | "license"

export type ItemAvailability = ItemAccess | ItemResolution

type Findings = Pick<RegistryViewItem, "resolution" | "access">

export function itemAvailability({ resolution, access }: Findings): ItemAvailability | undefined {
  if (!resolution) return undefined
  if (resolution === "gone") return "gone"
  return access ?? resolution
}

/** The words there is room for beside a name. */
export const AVAILABILITY_LABELS: Record<ItemAvailability, string> = {
  license: "License",
  account: "Free account",
  gated: "Login or license",
  unverified: "Access not checked",
  gone: "Unavailable",
}

/** The same, as a sentence. */
export const AVAILABILITY_DESCRIPTIONS: Record<ItemAvailability, string> = {
  license: "Its registry asks for a license to install it",
  account: "Its registry asks for a free account to install it",
  gated: "Its registry asks for a login or a license to install it",
  unverified: "Access not checked yet: it may ask for a login or a license",
  gone: "Listed by its registry, which no longer serves it",
}

/** Closed, but there for whoever signs in or pays. */
export function needsAccess(availability: ItemAvailability | undefined): boolean {
  return availability === "license" || availability === "account" || availability === "gated"
}

/**
 * The three places an item can be shown in, everywhere the site separates
 * them: what anyone can install, what its registry gives access to, and what
 * nobody can promise either way (not checked yet, or no longer served).
 */
export type AvailabilityGroup = "open" | "closed" | "unconfirmed"

export function availabilityGroup(availability: ItemAvailability | undefined): AvailabilityGroup {
  if (!availability) return "open"
  return needsAccess(availability) ? "closed" : "unconfirmed"
}

/** What each group is called, wherever the site separates them. */
export const GROUP_LABELS: Record<AvailabilityGroup, string> = {
  open: "Free",
  closed: "Premium",
  unconfirmed: "Not confirmed",
}

/** How access to a registry's closed items is asked for on its own site. */
export const ACCESS_ACTIONS = {
  license: "Get a license",
  account: "Sign up",
  gated: "Get access",
} as const

export interface AvailabilitySummary {
  total: number
  /** Items the origin served to an anonymous request. */
  open: number
  /** Items that ask for an account or a license. */
  closed: number
  /** Items nobody has checked. */
  unverified: number
  /** What every closed item asks for, or "gated" when they differ or don't say. */
  ask: "license" | "account" | "gated"
}

/** What a set of closed items asks for: one answer only when they all agree. */
export function summarizeAccess(
  availabilities: ReadonlyArray<ItemAvailability | undefined>
): AvailabilitySummary["ask"] {
  const asks = new Set(availabilities.filter(needsAccess))
  const [only] = asks
  return asks.size === 1 && (only === "license" || only === "account") ? only : "gated"
}

export function summarizeAvailability(items: readonly Findings[]): AvailabilitySummary {
  const availabilities = items.map(itemAvailability)
  const count = (test: (availability: ItemAvailability | undefined) => boolean) =>
    availabilities.filter(test).length
  return {
    total: items.length,
    open: count((availability) => !availability),
    closed: count(needsAccess),
    unverified: count((availability) => availability === "unverified"),
    ask: summarizeAccess(availabilities),
  }
}
