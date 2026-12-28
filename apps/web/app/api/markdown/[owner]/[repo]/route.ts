import { isCategory } from "@/lib/registry-mappings"
import { NextRequest } from "next/server"
import { generateMarkdownForItem } from "@/lib/markdown-generator"
import { resolveByHandle, parseGithubRef, entryHandle } from "@/lib/resolve-registry"
import { fetchItemData } from "@/lib/registry-item-source"
import { UNTIL_NEXT_DEPLOY } from "@/lib/cdn-cache"
import { loadDemosFor } from "@/lib/demos"

// Markdown export for handle-based item URLs: /{handle}/{item}.md
// (github-backed registries use the 3-segment route)
export const dynamic = 'force-dynamic'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ owner: string; repo: string }> }
) {
  const { owner: handle, repo: slug } = await params

  // Categories don't have markdown
  if (isCategory(slug)) {
    return new Response("Markdown not available for categories", { status: 404 })
  }

  const registry = await resolveByHandle(handle)
  if (!registry || parseGithubRef(registry.github_url)) {
    return new Response("Registry not found", { status: 404 })
  }

  const source = await fetchItemData(registry, slug)
  if (!source.ok) {
    return new Response(source.message, { status: source.status, headers: source.headers })
  }
  const itemData = source.item

  const demos = await loadDemosFor(registry)
  const markdown = generateMarkdownForItem(itemData, registry, `/${entryHandle(registry)}`, demos[itemData.name])

  return new Response(markdown, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': `max-age=3600, ${UNTIL_NEXT_DEPLOY}`,
    }
  })
}
