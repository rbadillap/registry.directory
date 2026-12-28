import { readFile } from "node:fs/promises"
import { join } from "node:path"
import type { DirectoryEntry } from "./types"
import type { ItemAccess } from "./item-availability"
import type { RegistryItem } from "./registry-types"
import { ourFailure } from "./failures.ts"

// The one source of truth. Everything the site renders about a
// registry's catalog comes from files committed under apps/web/data, produced
// by `pnpm index`, run locally. No page, route or build step
// reaches out to a third-party registry for an index any more.
//
// The mapping from a directory entry to its view file lives in the manifest,
// not in a key function duplicated here — the indexer writes the mapping it
// used, so the two halves can not drift apart.

const DATA_DIR = join(process.cwd(), "data")

export interface ManifestRegistry {
  /** Filename stem under data/registries. */
  key: string
  /** DirectoryEntry.name — the join key back to public/directory.json. */
  name: string
  /** The index URL the view was built from, kept for provenance. */
  url: string
  items: number
  /** "missing" = the indexer could not reach this origin and no view exists. */
  status: "ok" | "reused" | "missing"
  /** False when every sampled item was definitively gated at the origin. */
  resolvable: boolean
  /** Items the origin refuses with 401/402/403. Absent when none. */
  gated?: number
  /** Items the origin answers 404/410, or with a web page. Absent when none. */
  gone?: number
  /** Items no run has reached yet because the origin throttles the probe. */
  unverified?: number
  /** The origin inlines file content in its index. */
  originEmbedsContent?: boolean
  /** Why this view is a carry-forward rather than a fresh read. */
  error?: string
}

export interface Manifest {
  generatedAt: string
  date: string
  counts: {
    directory: number
    views: number
    ok: number
    reused: number
    missing: number
    items: number
    /** Absent in manifests written before the item probe existed. */
    gated?: number
    gone?: number
    unverified?: number
    github: number
    collections: number
  }
  registries: ManifestRegistry[]
}

/**
 * What the indexer's per-item probe found when it asked the origin for the
 * item. Absent: served — the item resolves. "gated": behind a paywall or a
 * login (401/402/403). "gone": listed in the index, not served (404/410, or
 * a web page where the JSON should be). "unverified": no run has reached it
 * yet, because the origin throttles the probe. Never set for a transient
 * failure. /r lists only items with no resolution.
 */
export type ItemResolution = "gated" | "gone" | "unverified"

/**
 * An item as the view lists it: the schema's fields, the probe's finding, and
 * what the author's index declares a closed item asks for.
 */
export type RegistryViewItem = RegistryItem & {
  resolution?: ItemResolution
  access?: ItemAccess
}

export interface RegistryView {
  key: string
  /** DirectoryEntry.name. */
  entry: string
  /** The registry's own name, as its index declares it. */
  name: string
  homepage: string
  indexUrl: string
  /** Where individual item JSONs live: `${itemBase}/{name}.json`. */
  itemBase: string
  resolvable: boolean
  /** The origin inlines file content in its index; the view strips it. */
  embedsContent?: boolean
  items: RegistryViewItem[]
}

/**
 * In a registry that served nothing to the probe, an item with no finding is
 * one nobody asked about, not one that is open. Views indexed before every
 * such registry was walked item by item hold items like that, and so does one
 * whose origin failed halfway through the walk.
 */
export function markUnprobed(view: RegistryView): RegistryView {
  if (view.resolvable) return view
  return {
    ...view,
    items: view.items.map((item) =>
      item.resolution ? item : { ...item, resolution: "unverified" }
    ),
  }
}

// The manifest is ~75 short records and every render path needs it, so it is
// read once per process. Views are not cached: the largest is several MB and
// holding all of them would cost more memory than the disk reads save.
let manifestPromise: Promise<Manifest | null> | null = null

async function readManifest(): Promise<Manifest | null> {
  try {
    const raw = await readFile(join(DATA_DIR, "manifest.json"), "utf8")
    return JSON.parse(raw) as Manifest
  } catch (error) {
    ourFailure("data: could not read manifest.json, run `pnpm index` from apps/web", error)
    return null
  }
}

export function loadManifest(): Promise<Manifest | null> {
  manifestPromise ??= readManifest()
  return manifestPromise
}

export async function loadRegistryView(
  entry: DirectoryEntry
): Promise<RegistryView | null> {
  const manifest = await loadManifest()
  const record = manifest?.registries.find((r) => r.name === entry.name)
  if (!record) {
    // Only when the manifest is there: without it, that failure is already recorded.
    if (manifest) ourFailure(`data: "${entry.name}" has no view, run \`pnpm index\` from apps/web`)
    return null
  }

  // A recorded gap, not a surprise: the indexer could not reach this origin
  // and said so. Callers already degrade gracefully on null.
  if (record.status === "missing") return null

  try {
    const raw = await readFile(
      join(DATA_DIR, "registries", `${record.key}.json`),
      "utf8"
    )
    return markUnprobed(JSON.parse(raw) as RegistryView)
  } catch (error) {
    ourFailure(`data: could not read registries/${record.key}.json`, error)
    return null
  }
}

export interface GitHubStatsEntry {
  stars: number
  lastCommit: string
  fetchedAt: string
}

let githubPromise: Promise<Record<string, GitHubStatsEntry>> | null = null

/** data/github.json: stars and last-push date, keyed by github_url. */
export function loadGitHubData(): Promise<Record<string, GitHubStatsEntry>> {
  githubPromise ??= readFile(join(DATA_DIR, "github.json"), "utf8")
    .then((raw) => JSON.parse(raw) as Record<string, GitHubStatsEntry>)
    .catch((error) => {
      ourFailure("data: could not read github.json", error)
      return {}
    })
  return githubPromise
}

let namespacesPromise: Promise<ReadonlySet<string>> | null = null

/**
 * data/namespaces.json: the short names the shadcn CLI can find by itself.
 * Unreadable means none are known, so a page shows a setup step it may not
 * need instead of a command that may not work.
 */
export function loadKnownNamespaces(): Promise<ReadonlySet<string>> {
  namespacesPromise ??= readFile(join(DATA_DIR, "namespaces.json"), "utf8")
    .then((raw) => new Set(JSON.parse(raw) as string[]))
    .catch((error) => {
      ourFailure("data: could not read namespaces.json", error)
      return new Set<string>()
    })
  return namespacesPromise
}

// --- derived surfaces --------------------------------------------------------
//
// collections.json and shipped.json are written by the same indexer run that
// writes the views, from the same snapshot history. They are read here rather
// than described again next to the page that renders them: one producer, one
// contract, one reader.

/** A registry as a collection presents it: the facts a card shows. */
export interface CollectionCard {
  name: string
  href: string
  avatar?: string
  description: string
  itemCount?: number
  /** The two commonest registry:* types, as the schema names them. */
  types?: string[]
  stars?: number
  updated?: string
  updatedDays?: number
  /** Declared paid offerings, by their schema key. */
  pro?: string[]
  sponsored?: boolean
  /** Why this registry is in this collection — "motion×466". */
  evidence?: string
}

export interface Collection {
  slug: string
  title: string
  standfirst: string
  /** How the members were selected. Recorded, not shown. */
  kind: "computed" | "curated"
  registries: CollectionCard[]
}

export interface CollectionsFile {
  meta: {
    date: string
    indexesOk?: number
    indexesTotal?: number
    totalItems: number
  }
  collections: Collection[]
}

/** One registry's additions on one date. */
export interface ShippedEntry {
  date: string
  /**
   * The date this was measured against. Equal to the day before `date` when
   * ingestion ran daily; further back when a day was missed, which is the
   * only way to tell six days of additions from one.
   */
  since: string
  registry: string
  avatar: string | null
  /** Route on this site, or null for an entry with no page of its own. */
  href: string | null
  added: string[]
}

export interface ShippedFile {
  date: string
  /** Rolling window in days; absent in files written before the window existed. */
  windowDays?: number
  note?: string
  entries: ShippedEntry[]
}

function loadDerived<T>(filename: string): Promise<T | null> {
  return readFile(join(DATA_DIR, filename), "utf8")
    .then((raw) => JSON.parse(raw) as T)
    .catch((error) => {
      ourFailure(`data: could not read ${filename}`, error)
      return null
    })
}

let collectionsPromise: Promise<CollectionsFile | null> | null = null
let shippedPromise: Promise<ShippedFile | null> | null = null

/** data/collections.json: the curated groupings, each carrying its criterion. */
export function loadCollections(): Promise<CollectionsFile | null> {
  collectionsPromise ??= loadDerived<CollectionsFile>("collections.json")
  return collectionsPromise
}

/** data/shipped.json: what each registry added lately. No page shows it now. */
export function loadShipped(): Promise<ShippedFile | null> {
  shippedPromise ??= loadDerived<ShippedFile>("shipped.json")
  return shippedPromise
}
