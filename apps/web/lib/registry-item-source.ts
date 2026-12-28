import type { DirectoryEntry } from "./types"
import type { RegistryItem } from "./registry-types"
import { BRIEFLY, FOR_AN_HOUR } from "./cdn-cache.ts"
import { registryFailure } from "./failures.ts"
import { registryFetch } from "./fetch-utils.ts"
import { originFailure } from "./origin-failure.ts"
import { loadRegistryView, type RegistryView } from "./registry-data.ts"

export type ItemSource =
  | { ok: true; item: RegistryItem }
  | { ok: false; status: number; message: string; headers?: Record<string, string> }

const NOT_FOUND: ItemSource = { ok: false, status: 404, message: "Item not found" }

function unavailable(status: number, message: string): ItemSource {
  return { ok: false, status, message, headers: { "Cache-Control": BRIEFLY } }
}

/**
 * An item's full record, source included, read from its origin registry.
 *
 * Pages do not use this: they render from the committed catalog, and the
 * browser asks the aggregated endpoint for the source of the one item being
 * read. It serves the Markdown handlers, which answer a single item on demand
 * and have nowhere else to get its contents.
 */
export async function fetchItemData(
  registry: DirectoryEntry,
  itemName: string
): Promise<ItemSource> {
  const view = await loadRegistryView(registry)
  if (!view?.itemBase) {
    return unavailable(503, `The components of "${registry.name}" can't be read right now. Try again later.`)
  }
  return readItem(view, registry.name, itemName)
}

export async function readItem(
  view: Pick<RegistryView, "itemBase" | "items">,
  registryName: string,
  itemName: string
): Promise<ItemSource> {
  const resolution = view.items.find((item) => item.name === itemName)?.resolution
  const isListed = view.items.some((item) => item.name === itemName) && resolution !== "gone"

  let response: Response
  let text: string
  try {
    response = await registryFetch(`${view.itemBase}/${itemName}.json`, {
      timeout: 5000,
      // The markdown routes hold the answer at the CDN until the next
      // deployment; a data-cache copy would only be rewritten daily.
      cache: "no-store",
    })
    text = await response.text()
  } catch (error) {
    registryFailure(registryName, "didn't answer", error)
    return unavailable(502, `Origin registry "${registryName}" didn't answer. Try again later.`)
  }

  const { status } = response
  if (status === 404 || status === 410) return NOT_FOUND
  if (!isListed && !response.ok && status !== 429) return NOT_FOUND

  if (status === 401 || status === 402 || (status === 403 && resolution === "gated")) {
    return {
      ok: false,
      status: 403,
      message: `"${itemName}" asks for a login or a license from ${registryName}.`,
      headers: { "Cache-Control": FOR_AN_HOUR },
    }
  }

  if (!response.ok) {
    registryFailure(registryName, `responded ${status}`)
    const failure = originFailure(status, registryName, itemName, response.headers.get("retry-after"))
    return {
      ok: false,
      status: failure.status,
      message: failure.body.error,
      headers: { ...failure.headers, "Cache-Control": failure.cacheControl },
    }
  }

  const item = parseItem(text)
  if (item) return { ok: true, item }

  if (!isListed) return NOT_FOUND
  registryFailure(registryName, "answered something that isn't an item")
  return unavailable(502, `Origin registry "${registryName}" didn't answer with "${itemName}". Try again later.`)
}

function parseItem(text: string): RegistryItem | null {
  try {
    const data: unknown = JSON.parse(text)
    return data && typeof data === "object" && !Array.isArray(data) ? (data as RegistryItem) : null
  } catch {
    return null
  }
}
