import type { DirectoryEntry } from "./types"
import type { RegistryView, RegistryViewItem } from "./registry-data"

// The step some items need before `shadcn add` works.
//
// An item can depend on another by its registry's short name, "@acme/button".
// The CLI finds "@acme" on its own only if shadcn's public index lists it.
// For any other registry, a new project has to be told once where "@acme"
// lives; until then the CLI stops at `Unknown registry "@acme"` and installs
// nothing, even when the item itself was asked for by its full URL.
//
// Everything here is derived: which short names an item uses comes from its
// view, and which ones the CLI already knows from data/namespaces.json, which
// a full index refreshes. A registry that joins the public index stops
// showing the step without anyone editing it.

const NAMESPACED = /^(@[^/]+)\/(.+)$/

/** Short names are compared this way on both sides. */
const normalize = (namespace: string) =>
  `@${namespace.replace(/^@/, "").toLowerCase()}`

/** `@acme=https://acme.com/r/{name}.json`, as `shadcn registry add` takes it. */
export type InstallSetup = string[]

/**
 * Returns a function that says what an item of this registry needs first: an
 * empty list for an item that installs on its own.
 *
 * A name is only offered when everything that uses it points at this
 * registry's own items, because then its address is known. A name that belongs
 * to somebody else is left alone rather than guessed.
 */
export function createInstallSetup(
  view: Pick<RegistryView, "itemBase" | "items">,
  registry: Pick<DirectoryEntry, "namespace">,
  known: ReadonlySet<string>
): (item: RegistryViewItem) => InstallSetup {
  const byName = new Map(view.items.map((item) => [item.name, item]))
  const ownUrl = `${view.itemBase}/`

  const own = new Map<string, string>()
  const foreign = new Set<string>()
  const see = (written: string, target: string) => {
    if (byName.has(target)) own.set(normalize(written), written)
    else foreign.add(normalize(written))
  }
  for (const item of view.items) {
    for (const dependency of item.registryDependencies ?? []) {
      const match = NAMESPACED.exec(dependency)
      if (match) see(match[1]!, match[2]!)
    }
  }
  // An entry that installs as "@acme/item" uses the name in the command itself.
  const commandNamespace = registry.namespace && normalize(registry.namespace)
  if (commandNamespace) own.set(commandNamespace, commandNamespace)

  // "@shadcn" is built into the CLI.
  const missing = (key: string) =>
    key !== "@shadcn" && !known.has(key) && own.has(key) && !foreign.has(key)

  return (item) => {
    const needed = new Set<string>()
    if (commandNamespace && missing(commandNamespace)) needed.add(commandNamespace)

    // The CLI installs dependencies of dependencies, so a name two levels
    // down stops it just the same.
    const visited = new Set([item.name])
    const queue = [item]
    for (const current of queue) {
      for (const dependency of current.registryDependencies ?? []) {
        let target: string | undefined
        const match = NAMESPACED.exec(dependency)
        if (match) {
          const key = normalize(match[1]!)
          if (missing(key)) needed.add(key)
          if (own.has(key)) target = match[2]
        } else if (dependency.startsWith(ownUrl)) {
          target = dependency.slice(ownUrl.length).replace(/\.json$/, "")
        }
        const next = target === undefined ? undefined : byName.get(target)
        if (next && !visited.has(next.name)) {
          visited.add(next.name)
          queue.push(next)
        }
      }
    }

    return [...needed]
      .sort()
      .map((key) => `${own.get(key)}=${view.itemBase}/{name}.json`)
  }
}

/** What follows `npx shadcn@latest`. Quoted, or PowerShell reads "@" itself. */
export function setupArgs(setup: InstallSetup): string {
  return `registry add ${setup.map((entry) => `"${entry}"`).join(" ")}`
}
