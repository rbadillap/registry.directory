// What a component collection lets in, which component speaks for a registry,
// and the order of the page. A mistake here is quiet: the page still renders,
// with a button among the dashboards or a paid item in front of a free one.
//
// Run with: pnpm test

import { strict as assert } from "node:assert"
import { describe, it } from "node:test"
import {
  MIN_REGISTRIES,
  buildComponentCollection,
  distanceFromName,
  type CollectionSource,
  type ComponentCollectionDefinition,
} from "./component-collections.ts"
import type { RegistryViewItem } from "./registry-data.ts"

const kanban = ["kanban", "kanban board"]
const dashboard = ["dashboard"]
const table = ["data table", "datatable"]

const distance = (names: string[], name: string, title?: string) =>
  distanceFromName({ name, title }, names)

describe("distanceFromName", () => {
  it("accepts the plain name, numbered, pluralised or packaged", () => {
    assert.equal(distance(kanban, "kanban"), 0)
    assert.equal(distance(kanban, "kanban-board7", "Kanban board"), 0)
    assert.equal(distance(dashboard, "dashboards-block12", "Dashboards"), 0)
    assert.equal(distance(dashboard, "dashboard-shadcnui"), 0)
    assert.equal(distance(["sidebar"], "LineSidebar-JS-CSS", "LineSidebar"), 1)
    assert.equal(distance(["sidebar"], "ink/sidebar"), 1)
  })

  it("leaves out the demo that shows another item", () => {
    assert.equal(distance(kanban, "kanban-board-demo"), null)
  })

  it("counts what the author adds in front of it", () => {
    assert.equal(distance(dashboard, "revenue-dashboard"), 1)
    assert.equal(distance(table, "rich-data-table"), 1)
  })

  it("reads the noun at the end, so parts and neighbours stay out", () => {
    assert.equal(distance(dashboard, "dashboard-button"), null)
    assert.equal(distance(kanban, "kanban-column"), null)
    assert.equal(distance(table, "data-table-pagination"), null)
    assert.equal(distance(dashboard, "dashboard-sidebar-01"), null)
    assert.equal(distance(["sidebar"], "dashboard-sidebar-01"), 1)
  })

  it("ignores what comes after a qualifier, on either side of it", () => {
    assert.equal(distance(table, "x", "Data Table with Filters"), 0)
    assert.equal(distance(dashboard, "hero-20", "Hero with Dashboard"), null)
  })

  it("reads the family and the variant of a title apart", () => {
    assert.equal(distance(kanban, "kanban4", "Kanban 4 - Hiring pipeline board"), 0)
    assert.equal(distance(["timeline"], "timeline-milestones", "Timeline: Roadmap"), 0)
    assert.equal(distance(dashboard, "app-1", "App 1 - Dashboard"), 0)
    assert.equal(distance(table, "table-1", "Table 1 – Customer data table"), 1)
  })

  it("lets a numbered family say what its members are", () => {
    assert.equal(distance(dashboard, "progress-03", "Progress 03 - Skills Dashboard"), null)
  })

  it("lets the title overrule the slug", () => {
    assert.equal(distance(kanban, "kanban-roadmap", "Kanban Roadmap Picker"), null)
  })

  it("keeps likenesses out", () => {
    assert.equal(distance(kanban, "kanban", "Kanban Illustration"), null)
    assert.equal(distance(kanban, "sign-kanban-dots", "Sign: kanban (dots)"), null)
    assert.equal(distance(dashboard, "skeleton-07", "Skeleton - Dashboard"), null)
  })
})

const definition: ComponentCollectionDefinition = {
  slug: "kanban-boards",
  title: "Kanban boards",
  standfirst: "",
  names: kanban,
  plural: "kanban boards",
  builtWith: { "@dnd-kit/core": "dnd kit", motion: "Motion" },
}

type ItemFields = Pick<RegistryViewItem, "title" | "description" | "dependencies" | "resolution" | "access"> & {
  type?: string
}

const item = (name: string, extra: ItemFields = {}) =>
  ({ name, type: "registry:block", ...extra }) as RegistryViewItem

function source(name: string, extra: Partial<CollectionSource> = {}): CollectionSource {
  return {
    entry: { name, description: "", url: `https://${name}.test` },
    basePath: `/${name}`,
    avatarUrl: null,
    items: [item("kanban")],
    demos: {},
    ...extra,
  }
}

const filler = Array.from({ length: MIN_REGISTRIES }, (_, i) =>
  source(`filler-${String(i).padStart(2, "0")}`)
)

function cardOf(extra: Partial<CollectionSource>) {
  const collection = buildComponentCollection(definition, [source("one", extra), ...filler])
  return collection?.cards.find((card) => card.registry === "one")
}

describe("buildComponentCollection", () => {
  it("gives a registry one card, however many boards it has", () => {
    const card = cardOf({ items: [item("kanban-1"), item("kanban-2"), item("kanban-3")] })
    assert.equal(card?.name, "kanban-1")
    assert.equal(card?.more, 2)
  })

  it("prefers what the origin serves, then a preview, then the plainest name", () => {
    assert.equal(
      cardOf({
        items: [item("kanban", { resolution: "gated" }), item("sales-kanban")],
        demos: { kanban: "https://one.test/kanban" },
      })?.name,
      "sales-kanban"
    )
    assert.equal(
      cardOf({
        items: [item("kanban"), item("sales-kanban")],
        demos: { "sales-kanban": "https://one.test/sales" },
      })?.name,
      "sales-kanban"
    )
    assert.equal(cardOf({ items: [item("sales-kanban"), item("kanban")] })?.name, "kanban")
  })

  it("still shows a registry whose boards all ask for a licence", () => {
    const card = cardOf({ items: [item("kanban", { resolution: "gated" })] })
    assert.equal(card?.name, "kanban")
    assert.equal(card?.availability, "gated")
  })

  it("says what a card asks for, and nothing when anyone can install it", () => {
    const availabilityOf = (fields: ItemFields) =>
      cardOf({ items: [item("kanban", fields)] })?.availability
    assert.equal(availabilityOf({}), undefined)
    assert.equal(availabilityOf({ resolution: "gated", access: "account" }), "account")
    assert.equal(availabilityOf({ resolution: "unverified" }), "unverified")
  })

  it("leaves out what is gone, retired, or not something to put on a screen", () => {
    assert.equal(cardOf({ items: [item("kanban", { resolution: "gone" })] }), undefined)
    assert.equal(cardOf({ items: [item("kanban", { description: "Deprecated: use board." })] }), undefined)
    assert.equal(cardOf({ items: [item("kanban", { type: "registry:hook" })] }), undefined)
    assert.equal(cardOf({ items: [item("kanban", { type: "registry:example" })] }), undefined)
  })

  it("leaves out a compound that names something else", () => {
    const collection = buildComponentCollection(
      { ...definition, notNames: ["ad kanban"] },
      [source("one", { items: [item("brand-ad-kanban"), item("sales-kanban")] }), ...filler]
    )
    const card = collection?.cards.find((c) => c.registry === "one")
    assert.equal(card?.name, "sales-kanban")
    assert.equal(card?.more, 0)
  })

  it("leaves icon registries out", () => {
    const icons = source("some/icons")
    const collection = buildComponentCollection(definition, [icons, ...filler])
    assert.equal(collection?.cards.length, filler.length)
  })

  it("names the packages the collection tells apart, whatever their version", () => {
    assert.deepEqual(
      cardOf({
        items: [item("kanban", { dependencies: ["@dnd-kit/core@^6.1.0", "lucide-react", "motion"] })],
      })?.builtWith,
      ["dnd kit", "Motion"]
    )
  })

  it("drops a description that only repeats the title", () => {
    const describe = (description: string) =>
      cardOf({ items: [item("kanban", { title: "Kanban board", description })] })?.description
    assert.equal(describe("Kanban Board."), "")
    assert.equal(describe("Kanban board with columns"), "Kanban board with columns")
  })

  it("orders by stars, then by name, and never by partnership", () => {
    const affiliate = { url: "", affiliate_url: "https://b.test/?ref=x", label: "", program: "" }
    const collection = buildComponentCollection(definition, [
      ...filler,
      source("b-partner", { affiliate }),
      source("few", { stars: 3 }),
      source("many", { stars: 900 }),
      source("a-plain"),
    ])
    assert.deepEqual(
      collection?.cards.slice(0, 4).map((card) => card.registry),
      ["many", "few", "a-plain", "b-partner"]
    )
  })

  it("is no collection when too few registries have one", () => {
    assert.equal(buildComponentCollection(definition, filler.slice(1)), null)
  })
})
