import { loadComponentCollectionSummaries } from "@/lib/component-collections-data"

// What the collection tiles show, for the not-found page to fetch. Next sends
// that page inside every other one, so it can't carry this data itself.
// Written once per deployment.
export const dynamic = "force-static"

export async function GET() {
  return Response.json(await loadComponentCollectionSummaries())
}
