import { after, type NextRequest } from "next/server"
import { prepareSearchIndex, searchPrepared, type PreparedIndex } from "@/lib/search-utils"
import type { IndexedItem } from "@/lib/items-index"
import { loadCatalog, type Catalog, type CatalogItem } from "@/lib/catalog"
import { registryFetch } from "@/lib/fetch-utils"
import { BRIEFLY, NEVER, UNTIL_NEXT_DEPLOY } from "@/lib/cdn-cache"
import { originFailure } from "@/lib/origin-failure"
import { trackRegistryEvent } from "@/lib/registry-analytics"
import { isFirstPage, pagingShape, programName } from "@/lib/registry-requests"

// Aggregated shadcn registry endpoint (dynamic search protocol):
//
//   GET /r/registry.json                → full catalog (static ingesters)
//   GET /r/registry.json?q=&type=&limit=&offset= → server-side search with
//       a pagination object; the shadcn CLI trusts our ranking end-to-end
//   GET /r/{handle}/{item}.json         → item JSON proxied from the origin
//       registry (the CLI resolves installs through the same namespace
//       that answered the search)
//
// Configure as: "@registrydirectory": "https://registry.directory/r/{name}.json"

export const dynamic = "force-dynamic"

const DEFAULT_LIMIT = 100
const MAX_LIMIT = 1000
// Scoring cost is items × query terms; an unbounded q would let a single
// request buy arbitrary CPU. 200 chars covers any real component search.
const MAX_QUERY_LENGTH = 200

const JSON_HEADERS = {
  "Content-Type": "application/json",
  "X-Content-Type-Options": "nosniff",
  "Access-Control-Allow-Origin": "*",
} as const

// Cached per full URL at the CDN, except a search. What the catalog decides
// holds until the next deployment; a 5xx, or anything an origin answered
// besides the item, may not repeat, so the caller can keep it only briefly.
function jsonResponse(
  body: unknown,
  status = 200,
  cacheControl = status >= 500 ? BRIEFLY : UNTIL_NEXT_DEPLOY,
  headers?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, ...headers, "Cache-Control": cacheControl },
  })
}

// searchItems scores IndexedItem.name — feed it the ORIGINAL item name so
// exact matches keep their bonus, and carry the catalog item alongside.
type SearchableItem = IndexedItem & { catalogItem: CatalogItem }

// Normalising the catalogue is the expensive half of a search, and every
// request would otherwise redo it for all of the items. The catalogue is
// immutable within a process, so the prepared form is cached with it.
const searchableCache = new WeakMap<Catalog, PreparedIndex<SearchableItem>>()

function searchables(catalog: Catalog): PreparedIndex<SearchableItem> {
  let list = searchableCache.get(catalog)
  if (!list) {
    const items: SearchableItem[] = catalog.items.map((item) => ({
      name: item.name,
      type: item.type,
      description: item.description,
      categories: item.categories,
      registry: {
        name: item.registryName,
        basePath: `/${item.handle}`,
        avatarUrl: null,
      },
      catalogItem: item,
    }))
    list = prepareSearchIndex(items)
    searchableCache.set(catalog, list)
  }
  return list
}

function publicItem(item: CatalogItem) {
  return {
    name: item.namespaced,
    type: item.type,
    description: item.description
      ? `[${item.registryName}] ${item.description}`
      : `[${item.registryName}]`,
    // registry:font is the one type whose catalog entry must carry more
    // than name/type/description: without `font` the entry fails the schema.
    ...(item.font ? { font: item.font } : {}),
  }
}

function catalogResponse(catalog: Catalog, request: NextRequest): Response {
  const params = request.nextUrl.searchParams
  const q = params.get("q")?.trim().slice(0, MAX_QUERY_LENGTH)
  const typeParam = params.get("type")
  const hasSearchParams =
    params.has("q") || params.has("type") || params.has("limit") || params.has("offset")

  let results: CatalogItem[]
  if (q) {
    results = searchPrepared(searchables(catalog), q).map((s) => s.catalogItem)
  } else {
    results = catalog.items
  }

  if (typeParam) {
    const types = new Set(
      typeParam
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (t.startsWith("registry:") ? t : `registry:${t}`))
    )
    results = results.filter((item) => types.has(item.type))
  }

  const limit = hasSearchParams
    ? Math.min(Math.max(Number(params.get("limit")) || DEFAULT_LIMIT, 1), MAX_LIMIT)
    : results.length
  const offset = Math.max(Number(params.get("offset")) || 0, 0)
  const page = results.slice(offset, offset + limit)

  if (q && isFirstPage(params)) {
    const search = {
      search_query: q,
      results_count: results.length,
      program: programName(request.headers.get("user-agent")),
      paging: pagingShape(params),
    }
    after(() => trackRegistryEvent(request, "r.search.performed", search))
  }

  const body = {
    $schema: "https://ui.shadcn.com/schema/registry.json",
    // The official index compares this, lowercased and without the "@", to
    // the namespace it lists us under; "registry.directory" did not match.
    name: "registrydirectory",
    homepage: "https://registry.directory",
    items: page.map(publicItem),
    pagination: {
      total: results.length,
      offset,
      limit,
      hasMore: offset + limit < results.length,
    },
  }

  // Every search is counted, so none is answered from the CDN.
  return q ? jsonResponse(body, 200, NEVER) : jsonResponse(body)
}

async function itemResponse(catalog: Catalog, namespaced: string): Promise<Response> {
  const item = catalog.items.find((i) => i.namespaced === namespaced)
  if (!item) {
    return jsonResponse(
      { error: `Item "${namespaced}" not found in the registry.directory catalog.` },
      404
    )
  }

  const registry = catalog.registries[item.handle]
  if (!registry) {
    return jsonResponse(
      { error: `Origin registry for "${namespaced}" is not resolvable.` },
      404
    )
  }
  const originUrl = `${registry.itemBase}/${item.name}.json`

  try {
    const response = await registryFetch(originUrl, {
      timeout: 10000,
      // The CDN holds the answer until the next deployment; a second copy
      // in the data cache would only be rewritten every day it is asked for.
      cache: "no-store",
    })

    if (!response.ok) {
      const failure = originFailure(
        response.status,
        item.registryName,
        item.name,
        response.headers.get("retry-after")
      )
      return jsonResponse(failure.body, failure.status, failure.cacheControl, failure.headers)
    }

    const originItem = (await response.json()) as Record<string, unknown>
    // Keep the identity the search result promised. registryDependencies
    // pass through untouched: a plain dep name natively resolves to
    // @shadcn, never to the origin registry — same semantics as a direct
    // URL install.
    originItem.name = namespaced
    return jsonResponse(originItem)
  } catch {
    return jsonResponse(
      { error: `Failed to reach origin registry "${item.registryName}".` },
      502
    )
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
): Promise<Response> {
  const { path } = await params
  const joined = path.join("/")

  const catalog = await loadCatalog()
  if (!catalog) {
    return jsonResponse({ error: "Catalog unavailable, try again shortly." }, 503)
  }

  if (joined === "registry.json" || joined === "registry") {
    return catalogResponse(catalog, request)
  }

  const namespaced = joined.replace(/\.json$/, "")
  return itemResponse(catalog, namespaced)
}

export function OPTIONS(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    },
  })
}
