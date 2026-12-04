// Loader hooks for tests that load the app's server code in plain Node, as
// Next's bundler would. Only these three things differ from plain Node:
// - `server-only`, which Next supplies and isn't installed, is an empty module;
// - `@/…` resolves from apps/web, as tsconfig's paths say;
// - a JSON import without `with { type: "json" }`, which Next allows, becomes
//   a module that exports the parsed file;
// - a package subpath without an extension, such as `next/server`, gets `.js`
//   when plain Node can't find it. Next 15 has no exports map, and its
//   bundler adds the extension;
// - a relative import without an extension, such as `./db`, gets `.ts`,
//   `.tsx` or `/index.ts` when plain Node can't find it.
// Everything else resolves and loads normally. Tests only.

import { readFileSync, statSync } from "node:fs"
import { fileURLToPath, pathToFileURL } from "node:url"

const WEB = new URL("../../", import.meta.url)

const isFile = (path) => {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

export async function resolve(specifier, context, next) {
  if (specifier === "server-only") return { url: "data:text/javascript,", shortCircuit: true }
  if (specifier.startsWith("@/")) {
    const base = fileURLToPath(new URL(specifier.slice(2), WEB))
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) {
      if (isFile(candidate)) return { url: pathToFileURL(candidate).href, shortCircuit: true }
    }
  }
  try {
    return await next(specifier, context)
  } catch (error) {
    if (error?.code !== "ERR_MODULE_NOT_FOUND") throw error
    // A relative import without an extension, such as `./db`, as Next allows.
    if (/^\.\.?\//.test(specifier) && !/\.[a-z]+$/.test(specifier) && context.parentURL?.startsWith("file:")) {
      const base = fileURLToPath(new URL(specifier, context.parentURL))
      for (const candidate of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) {
        if (isFile(candidate)) return { url: pathToFileURL(candidate).href, shortCircuit: true }
      }
    }
    // A bare package subpath with no extension, and only once.
    if (/^(@[^/]+\/)?[^./@][^/]*\/[^.]+$/.test(specifier)) return next(`${specifier}.js`, context)
    throw error
  }
}

export async function load(url, context, next) {
  if (url.startsWith("file:") && url.endsWith(".json") && !context.importAttributes?.type) {
    const source = `export default ${readFileSync(fileURLToPath(url), "utf8")}`
    return { format: "module", source, shortCircuit: true }
  }
  return next(url, context)
}
