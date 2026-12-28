import { loadComponentCollectionSummaries } from "@/lib/component-collections-data"

export const dynamic = "force-static"

export async function GET() {
  return Response.json(await loadComponentCollectionSummaries())
}
