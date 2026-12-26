// The short names ("@acme") the shadcn CLI can find by itself, into
// data/namespaces.json.
//
// The CLI looks an unknown name up in shadcn's public index. The site reads
// this copy to know when a registry's items need a setup step first: see
// lib/install-setup.ts. Names only, because nothing here needs the rest.

import { join } from "node:path";
import { DATA_DIR, fetchWithRetries, readJsonFile, writeJsonFile } from "../lib/data-io.mjs";

const INDEX_URL = "https://ui.shadcn.com/r/registries.json";
const NAMESPACES_PATH = join(DATA_DIR, "namespaces.json");

/** The names in a public index, or null when it is not one. */
export function namesFrom(index) {
  if (!Array.isArray(index)) return null;
  const names = index
    .map((registry) => registry?.name)
    .filter((name) => typeof name === "string" && /^@[^/\s]+$/.test(name))
    .map((name) => name.toLowerCase());
  return names.length > 0 ? [...new Set(names)].sort() : null;
}

/**
 * Keeps the committed list when the index can't be read. Writing an empty one
 * would tell every page that its items need a step they don't.
 */
export async function indexNamespaces({ fetchIndex = fetchWithRetries } = {}) {
  const { json, error } = await fetchIndex(INDEX_URL);
  const names = namesFrom(json);
  if (!names) {
    const kept = (await readJsonFile(NAMESPACES_PATH)) ?? [];
    console.log(`namespaces: kept ${kept.length} (${error ?? "not a list of registries"})`);
    return kept;
  }
  await writeJsonFile(NAMESPACES_PATH, names);
  console.log(`namespaces: ${names.length} known to the shadcn CLI`);
  return names;
}
