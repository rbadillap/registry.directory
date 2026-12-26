import { availabilityGroup, itemAvailability, type ItemAvailability } from "./item-availability.ts"
import type { RegistryViewItem } from "./registry-data"
import type { AffiliateConfig, DirectoryEntry } from "./types"

// Collections of components: one page per need, one card per registry.
//
// The home's collections (data/collections.json) group registries and answer
// "whose work should I look at?". These group components and answer "which of
// these should I use?". Both are queries over the committed views, and both
// carry the words of the query that formed them.
//
// Pure on purpose: no filesystem, so the rules can be tested on their own.
// lib/component-collections-data.ts feeds it the views.

export interface ComponentCollectionDefinition {
  slug: string
  title: string
  standfirst: string
  /** What the thing is called, singular, lowercase, words split by spaces. */
  names: readonly string[]
  /** Compounds that end in the name and are something else. */
  notNames?: readonly string[]
  /** The noun a count takes: "36 kanban boards". */
  plural: string
  /** Packages worth telling apart here, by the name a reader knows. */
  builtWith: Readonly<Record<string, string>>
}

/**
 * A need earns a collection when its options can stand in for one another:
 * someone comparing two kanban boards is choosing one. "Charts" fails that —
 * a pie chart is no alternative to a candlestick — and so does "buttons".
 */
export const COMPONENT_COLLECTIONS: readonly ComponentCollectionDefinition[] = [
  {
    slug: "dashboards",
    title: "Dashboards",
    standfirst: "Whole screens for metrics and records, ready for your data.",
    names: ["dashboard"],
    plural: "dashboards",
    builtWith: {
      recharts: "Recharts",
      "@tanstack/react-table": "TanStack Table",
      "@dnd-kit/core": "dnd kit",
    },
  },
  {
    slug: "kanban-boards",
    title: "Kanban boards",
    standfirst: "Boards with columns and cards you move between them.",
    names: ["kanban", "kanban board"],
    plural: "kanban boards",
    builtWith: {
      "@dnd-kit/core": "dnd kit",
      "@dnd-kit/react": "dnd kit",
      "@atlaskit/pragmatic-drag-and-drop": "Pragmatic drag and drop",
      "@hello-pangea/dnd": "hello-pangea/dnd",
      motion: "Motion",
      "framer-motion": "Motion",
    },
  },
  {
    slug: "data-tables",
    title: "Data tables",
    standfirst: "Tables that sort, filter and page through many rows.",
    names: ["data table", "datatable"],
    plural: "data tables",
    builtWith: {
      "@tanstack/react-table": "TanStack Table",
      "@tanstack/react-virtual": "TanStack Virtual",
      "@dnd-kit/core": "dnd kit",
    },
  },
  {
    slug: "timelines",
    title: "Timelines",
    standfirst: "Events in order: activity, history, milestones and progress.",
    names: ["timeline"],
    plural: "timelines",
    builtWith: {
      motion: "Motion",
      "framer-motion": "Motion",
      gsap: "GSAP",
    },
  },
  {
    slug: "sidebars",
    title: "Sidebars",
    standfirst: "Panels down the side of an app, for navigation, chats and comments.",
    names: ["sidebar"],
    // An ad made to sit in one.
    notNames: ["ad sidebar"],
    plural: "sidebars",
    builtWith: {
      "@base-ui/react": "Base UI",
      "@base-ui-components/react": "Base UI",
      "react-aria-components": "React Aria",
      "radix-ui": "Radix",
      motion: "Motion",
      "framer-motion": "Motion",
    },
  },
]

// --- Is this item one? -------------------------------------------------------

// Something a person can put on a screen. An example shows another item, and
// a hook, a lib or a theme is a part of one.
const TYPES = new Set([
  "registry:ui",
  "registry:component",
  "registry:block",
  "registry:page",
  "registry:item",
])

// Words that say how an item is packaged, not what it is: "Dashboard page",
// "timeline-block-shadcnui".
const PACKAGING = new Set([
  "app",
  "application",
  "base",
  "baseui",
  "basic",
  "block",
  "component",
  "default",
  "layout",
  "page",
  "shadcnui",
  "simple",
  "template",
])

// A picture of a thing, or what stands in for it while it loads, is not the
// thing: "Skeleton 07 - Dashboard", "Sign: kanban", "Kanban Illustration".
const LIKENESS = /\b(?:icon|illustration|image|logo|mockup|sign|skeleton|wireframe)s?\b/i

// The author's own word that people should reach for something else.
const RETIRED = /\b(?:deprecated|legacy|compatibility alias)\b/i

// In English what follows one of these describes the thing before it: a
// "kanban board with swimlanes" is a kanban board, and a "hero with
// dashboard" is a hero.
const QUALIFIER = /\s(?:with|for|in|on|by|from|to|of|that|where|using|via)\s.*$/

function singular(word: string): string {
  return word.length > 3 && word.endsWith("s") && !word.endsWith("ss")
    ? word.slice(0, -1)
    : word
}

/** The words of one phrase up to its head noun: "Timeline 02" → [timeline]. */
function headWords(phrase: string): string[] {
  const text = ` ${phrase} `
    // LineSidebar → Line Sidebar
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[-_/]+/g, " ")
    // board2 → board 2
    .replace(/([a-z])(\d+)\b/g, "$1 $2")
    .replace(QUALIFIER, "")
  const words = text.match(/[a-z0-9]+/g) ?? []
  while (words.length > 0) {
    const last = words[words.length - 1]!
    if (/^\d+$/.test(last) || PACKAGING.has(singular(last))) words.pop()
    else break
  }
  return words.map(singular)
}

// "Kanban 4 - Hiring pipeline board" and "Timeline: Roadmap" are two phrases:
// the family the item belongs to, and what sets it apart. So are the two
// sides of an ampersand and of a comma, and what a parenthesis adds.
function phrases(title: string): string[] {
  return title.split(/\s[-–—]\s|[:–—&,(]/).filter((part) => part.trim())
}

// A numbered family says what its members are: "Progress 03 - Skills
// Dashboard" is a progress bar. One that names only packaging ("App 1 -
// Dashboard") or the same noun in fewer words ("Table 1 – Customer data
// table") leaves the rest of the title to say it.
function phrasesThatCount(title: string, targets: string[][]): string[] {
  const parts = phrases(title)
  const family = parts[0]
  if (parts.length < 2 || !family || !/\d\s*$/.test(family)) return parts
  const noun = headWords(family).at(-1)
  const open = noun === undefined || targets.some((target) => target.at(-1) === noun)
  return open ? parts : [family]
}

function targetsOf(names: readonly string[]): string[][] {
  return names.map((name) => name.split(" ").map(singular))
}

/** Words before the name in a phrase that ends in it; null when it doesn't. */
function extraWords(phrase: string, targets: string[][]): number | null {
  const words = headWords(phrase)
  const extras = targets
    .filter((target) => target.every((w, i) => words[words.length - target.length + i] === w))
    .map((target) => words.length - target.length)
  return extras.length > 0 ? Math.min(...extras) : null
}

/**
 * How many words the author adds to the plain name, or null when the item is
 * something else.
 *
 * The author's words decide, and the noun at the end is what the thing is. A
 * "revenue dashboard" is a dashboard; a "dashboard button" is a button. When
 * the title mentions the name without ending in it, the title is saying the
 * item is another thing, and it outweighs the slug: Tailark's `kanban` is
 * titled "Kanban Illustration".
 */
export function distanceFromName(
  item: Pick<RegistryViewItem, "name" | "title">,
  names: readonly string[]
): number | null {
  const targets = targetsOf(names)
  const best = (parts: string[]): number | null => {
    const found = parts.map((part) => extraWords(part, targets)).filter((n): n is number => n !== null)
    return found.length > 0 ? Math.min(...found) : null
  }

  const title = item.title?.trim()
  if (LIKENESS.test(`${title ?? ""} ${item.name.replace(/[-_/]+/g, " ")}`)) return null
  if (title) {
    const fromTitle = best(phrasesThatCount(title, targets))
    if (fromTitle !== null) return fromTitle
    const flat = ` ${title.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/[^a-z]+/g, " ")} `
    if (names.some((name) => flat.includes(` ${name}`))) return null
  }
  return extraWords(item.name, targets)
}

// --- Building a collection ---------------------------------------------------

/** One registry with everything the rules look at. */
export interface CollectionSource {
  entry: DirectoryEntry
  basePath: string
  avatarUrl: string | null
  items: readonly RegistryViewItem[]
  /** Item name → its page on the author's site. */
  demos: Readonly<Record<string, string>>
  stars?: number
  affiliate?: AffiliateConfig
}

/** A registry's entry in a collection: the one item that stands for it. */
export interface ComponentCollectionCard {
  registry: string
  avatar: string | null
  href: string
  name: string
  title: string
  description: string
  /** What it is built with, among the packages the collection tells apart. */
  builtWith: string[]
  /** Why not everyone can install it; absent when everyone can. */
  availability?: ItemAvailability
  /** Other items of the same registry that also belong here. */
  more: number
  demo?: string
  stars?: number
  affiliate?: AffiliateConfig
}

export interface ComponentCollection {
  slug: string
  title: string
  standfirst: string
  plural: string
  /** The name to search for, to find every item of the collection. */
  query: string
  /** Every item that qualified, across all the registries. */
  total: number
  cards: ComponentCollectionCard[]
}

/** Below this a page compares too little to be worth opening. */
export const MIN_REGISTRIES = 12

/**
 * The line under the title, on the home and on /collections. It doesn't name
 * the collections, because the tiles below already do. "Dozens" is true while
 * the smallest one has at least 24 registries: check it before adding a need
 * with fewer.
 */
export const COLLECTIONS_LINE = "One need, dozens of ways to build it."

/** `@tanstack/react-table@^9.3.1` → `@tanstack/react-table` */
function packageName(dependency: string): string {
  const at = dependency.indexOf("@", 1)
  return at === -1 ? dependency : dependency.slice(0, at)
}

function builtWith(
  item: RegistryViewItem,
  labels: Readonly<Record<string, string>>
): string[] {
  const packages = new Set((item.dependencies ?? []).map(packageName))
  return [
    ...new Set(
      Object.entries(labels)
        .filter(([name]) => packages.has(name))
        .map(([, label]) => label)
    ),
  ]
}

function displayTitle(item: RegistryViewItem): string {
  return item.title?.trim() || item.name
}

/** Empty when the author only repeated the title. */
function descriptionBeyondTitle(item: RegistryViewItem): string {
  const description = item.description?.trim() ?? ""
  const plain = (text: string) => text.toLowerCase().replace(/[.\s]+$/, "")
  return plain(description) === plain(displayTitle(item)) ? "" : description
}

function cardFor(
  source: CollectionSource,
  definition: ComponentCollectionDefinition
): { card: ComponentCollectionCard; matches: number } | null {
  // Every item of an icon registry is an icon, whatever it is an icon of.
  if (/icons/i.test(source.entry.name)) return null

  const seen = new Set<string>()
  const matches = source.items.flatMap((item, position) => {
    // "gone": the author's index still lists it and the author's site no
    // longer serves it. There is nothing left to choose.
    if (item.resolution === "gone" || !TYPES.has(item.type) || seen.has(item.name)) return []
    if (RETIRED.test(`${item.title ?? ""} ${item.description ?? ""}`)) return []
    const distance = distanceFromName(item, definition.names)
    if (distance === null) return []
    if (distanceFromName(item, definition.notNames ?? []) !== null) return []
    seen.add(item.name)
    return [{
      item,
      position,
      distance,
      free: availabilityGroup(itemAvailability(item)) === "open",
      // Its slug says so, not only its title: sidebar-01 speaks for a
      // registry's sidebars better than collapsible-02 does.
      named: extraWords(item.name, targetsOf(definition.names)) !== null,
      demo: source.demos[item.name],
    }]
  })

  // One item stands for the registry: a free one over a premium
  // one, then one named for the thing, then one that can be seen working,
  // then the plainest name, then the author's own order.
  const [pick] = matches.sort(
    (a, b) =>
      Number(b.free) - Number(a.free) ||
      Number(b.named) - Number(a.named) ||
      Number(Boolean(b.demo)) - Number(Boolean(a.demo)) ||
      a.distance - b.distance ||
      a.position - b.position
  )
  if (!pick) return null
  const availability = itemAvailability(pick.item)

  return {
    matches: matches.length,
    card: {
      registry: source.entry.name,
      avatar: source.avatarUrl,
      href: `${source.basePath}/${pick.item.name}`,
      name: pick.item.name,
      title: displayTitle(pick.item),
      description: descriptionBeyondTitle(pick.item),
      builtWith: builtWith(pick.item, definition.builtWith),
      ...(availability ? { availability } : {}),
      more: matches.length - 1,
      ...(pick.demo ? { demo: pick.demo } : {}),
      ...(source.stars === undefined ? {} : { stars: source.stars }),
      ...(source.affiliate ? { affiliate: source.affiliate } : {}),
    },
  }
}

/**
 * The page's order, which the page states: the registry's GitHub stars, then
 * the registries without a public repository, by name. A partnership shows on
 * the card and is never read here.
 */
export function compareCards(
  a: ComponentCollectionCard,
  b: ComponentCollectionCard
): number {
  return (
    (b.stars ?? -1) - (a.stars ?? -1) ||
    a.registry.localeCompare(b.registry, "en")
  )
}

/** The collection, or null when too few registries have an answer to it. */
export function buildComponentCollection(
  definition: ComponentCollectionDefinition,
  sources: readonly CollectionSource[]
): ComponentCollection | null {
  const found = sources.flatMap((source) => cardFor(source, definition) ?? [])
  if (found.length < MIN_REGISTRIES) return null

  return {
    slug: definition.slug,
    title: definition.title,
    standfirst: definition.standfirst,
    plural: definition.plural,
    query: definition.names[0]!,
    total: found.reduce((sum, { matches }) => sum + matches, 0),
    cards: found.map(({ card }) => card).sort(compareCards),
  }
}
