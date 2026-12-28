// What /r notes about a request. Everything here is worked out from the
// request itself and says which program asked and what for, never who.

/** The program that asked, without its version: "shadcn", "curl", "GPTBot". */
export function programName(userAgent: string | null | undefined): string {
  const ua = userAgent?.trim()
  if (!ua) return "none"

  // Crawlers borrow a browser's name and put their own inside it.
  const crawler = ua.match(/\b([a-z][a-z-]*(?:bot|crawler|spider|indexer|-user))\b/i)
  if (crawler?.[1]) return crawler[1]

  if (/^(mozilla|opera)\//i.test(ua)) return "browser"

  // Anything else introduces itself first: "undici", "curl/8.7.1". A first
  // word that isn't shaped like a program's name isn't worth keeping.
  const name = ua.split(/[\s/(]/, 1)[0] ?? ""
  return /^[a-z][a-z0-9._-]{0,39}$/i.test(name) ? name : "other"
}

/**
 * Whether this program's component requests are counted one by one: the shadcn
 * CLI, and agents that fetch for a person ("Claude-User"). Anything else that
 * asks for components is mostly copying the catalog, a request per component,
 * which says nothing about installs. Its catalog requests and searches still
 * count, so a new program shows up there, and can be added here.
 */
export function countsItems(program: string): boolean {
  return program === "shadcn" || /-user$/i.test(program)
}

/**
 * Which paging parameters came with a search. The shadcn CLI and its MCP
 * server share a user agent, and this is where their requests differ: with
 * one registry, `shadcn search` sends "limit,offset", the MCP server's search
 * sends "limit", and its search for examples sends "none". Seen in shadcn
 * 4.24.1; a hint, not an identity.
 */
export function pagingShape(params: URLSearchParams): string {
  return ["limit", "offset"].filter((name) => params.has(name)).join(",") || "none"
}

/** The next pages of a search repeat it, so only the first one counts. */
export function isFirstPage(params: URLSearchParams): boolean {
  return !(Number(params.get("offset")) > 0)
}

export type ItemOrCatalog =
  | { kind: "item"; item: string; registry: string | null }
  | { kind: "catalog" }

/**
 * What a request to /r asked for besides a search, which its route records
 * because only the route knows how many results there were.
 */
export function itemOrCatalog(url: URL): ItemOrCatalog | null {
  const path = url.pathname.replace(/^\/r\//, "").replace(/\.json$/, "")
  if (!path) return null

  if (path === "registry") {
    if (url.searchParams.get("q")?.trim()) return null
    return isFirstPage(url.searchParams) ? { kind: "catalog" } : null
  }

  const slash = path.indexOf("/")
  return {
    kind: "item",
    // Analytics rejects values longer than 255 characters.
    item: path.slice(0, 255),
    registry: slash > 0 ? path.slice(0, slash) : null,
  }
}
