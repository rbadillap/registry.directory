/**
 * SECURITY: Explicit controlled mapping of registry types to URL slugs
 * DO NOT use string splitting or dynamic parsing
 */

import type { LucideIcon } from "lucide-react"
import {
  Package,
  Blocks,
  Code,
  Paintbrush,
  Box,
  Palette,
  FileCode,
  Diamond,
  Type,
  File,
} from "lucide-react"
import type { RegistryItem } from "./registry-types"

export const REGISTRY_TYPE_TO_SLUG = {
  "registry:ui": "ui",
  "registry:block": "blocks",
  "registry:component": "components",
  "registry:hook": "hooks",
  "registry:lib": "lib",
  "registry:page": "pages",
  "registry:theme": "themes",
  "registry:style": "styles",
  "registry:example": "examples",
  "registry:base": "base",
  "registry:font": "fonts",
  "registry:file": "files",
  "registry:item": "items",
  // registry:internal is NOT exposed
} as const

export const SLUG_TO_REGISTRY_TYPE = {
  ui: "registry:ui",
  blocks: "registry:block",
  components: "registry:component",
  hooks: "registry:hook",
  lib: "registry:lib",
  pages: "registry:page",
  themes: "registry:theme",
  styles: "registry:style",
  examples: "registry:example",
  base: "registry:base",
  fonts: "registry:font",
  files: "registry:file",
  items: "registry:item",
} as const

export type RegistrySlug = keyof typeof SLUG_TO_REGISTRY_TYPE
export type RegistryType = keyof typeof REGISTRY_TYPE_TO_SLUG

/**
 * Converts registry type to URL slug safely
 */
export function typeToSlug(type: string): string | null {
  return REGISTRY_TYPE_TO_SLUG[type as RegistryType] || null
}

/**
 * Converts URL slug to registry type safely
 */
export function slugToType(slug: string): string | null {
  return SLUG_TO_REGISTRY_TYPE[slug as RegistrySlug] || null
}

/**
 * Groups registry items by category (slug)
 */
export function groupItemsByCategory<T extends RegistryItem>(items: readonly T[]) {
  const grouped = new Map<string, T[]>()

  for (const item of items) {
    const slug = typeToSlug(item.type)
    if (!slug) continue // Skip internal types

    if (!grouped.has(slug)) {
      grouped.set(slug, [])
    }
    grouped.get(slug)!.push(item)
  }

  return grouped
}

/**
 * Human-readable labels for registry type slugs.
 * Consolidates the duplicated CATEGORY_LABELS that existed in
 * file-tree.tsx, [slug]/page.tsx, and [slug]/opengraph-image.tsx.
 */
export const REGISTRY_TYPE_LABELS: Record<string, string> = {
  ui: "Components",
  blocks: "Blocks",
  components: "Components",
  hooks: "Hooks",
  lib: "Utilities",
  pages: "Demo Pages",
  themes: "Themes",
  styles: "Styles",
  examples: "Examples",
  base: "Base",
  fonts: "Fonts",
  files: "Files",
  items: "Items",
}

/**
 * Singular form of a REGISTRY_TYPE_LABELS value, for prose that describes one
 * item ("a shadcn block") rather than a category ("Blocks"). Handles the -ies
 * plural so "Utilities" becomes "utility"; labels that are already singular
 * ("Base") pass through untouched.
 */
export function singularType(label: string): string {
  const lower = label.toLowerCase()
  if (lower.endsWith("ies")) return `${lower.slice(0, -3)}y`
  if (lower.endsWith("s")) return lower.slice(0, -1)
  return lower
}

/**
 * Relevance-based ordering: installable → configuration → reference → other
 */
/**
 * The paid offerings a registry can declare, in the words a reader uses.
 * Keys are the schema's, so this is the only place they become English.
 */
export const PRO_OFFERING_LABELS: Record<string, string> = {
  pro_blocks: "pro blocks",
  templates: "templates",
  figma_kit: "figma",
  mcp_agent: "mcp",
  team_license: "team",
}

export const REGISTRY_TYPE_ORDER: string[] = [
  "ui", "components", "blocks", "hooks",
  "styles", "themes",
  "examples", "pages",
  "lib", "base", "fonts", "files", "items",
]

/**
 * Icons for each registry type slug.
 */
export const REGISTRY_TYPE_ICONS: Record<string, LucideIcon> = {
  ui: Package,
  blocks: Blocks,
  components: Diamond,
  hooks: Code,
  lib: FileCode,
  pages: FileCode,
  themes: Paintbrush,
  styles: Palette,
  examples: Box,
  base: Box,
  fonts: Type,
  files: File,
  items: Package,
}

/**
 * Sort type slugs by relevance order.
 */
export function sortByTypeRelevance(slugs: string[]): string[] {
  return [...slugs].sort((a, b) => {
    const ai = REGISTRY_TYPE_ORDER.indexOf(a)
    const bi = REGISTRY_TYPE_ORDER.indexOf(b)
    return (ai === -1 ? 999 : ai) - (bi === -1 ? 999 : bi)
  })
}

/**
 * Whether a slug names a category rather than an item. The two share one path
 * segment, so every surface that resolves `${basePath}/${slug}` has to ask.
 */
export function isCategory(slug: string): boolean {
  return slug in SLUG_TO_REGISTRY_TYPE
}
