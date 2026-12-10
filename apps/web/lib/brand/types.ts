// What the brand API sends and receives. Types and limits only, so client
// components can import it without pulling in the linter.

import type { DarkChoices, DarkOverrides } from "@workspace/brand/dark"
import type { LightTheme } from "@workspace/brand/theme"

export const MAX_DESIGN_BYTES = 256 * 1024

export function isTooLarge(text: string): boolean {
  return new TextEncoder().encode(text).byteLength > MAX_DESIGN_BYTES
}

/** The linter's rules that can become a finding, in @google/design.md 0.4.0. */
export const LINTER_RULES = [
  "broken-ref",
  "contrast-ratio",
  "missing-primary",
  "missing-typography",
  "orphaned-tokens",
  "redundant-omission",
  "section-order",
  "token-like-ignored",
  "unknown-key",
  "unknown-omission",
] as const

/**
 * Our names for the linter's findings that have no rule name. The linter's
 * `broken-ref` about an unknown component property is `unknown-property` too.
 */
export const OUR_RULES = [
  "duplicate-token",
  "invalid-color",
  "invalid-font",
  "invalid-length",
  "unexpected-shape",
  "unknown-property",
] as const

/**
 * Every rule name we show or record. Nothing else ever goes in an event's
 * rules: any other finding, with no rule name or with a name that isn't on
 * these lists, is `other`.
 */
export type Rule = (typeof LINTER_RULES)[number] | (typeof OUR_RULES)[number] | "other"

/** How a file we can't read is recorded. */
export const UNREADABLE_RULE = "unreadable-file"

export interface DiffLine {
  sign: "-" | "+"
  text: string
}

export interface BrandFinding {
  /** Errors block saving. Warnings are suggestions. */
  severity: "error" | "warning"
  rule: Rule
  path: string
  title: string
  why: string
  fix: string
  diff: DiffLine[]
}

export interface UnreadableDesign {
  status: "unreadable"
  reason: string
  title: string
  why: string
  fix: string
  diff: DiffLine[]
}

export interface CheckedDesign {
  status: "checked"
  name: string
  findings: BrandFinding[]
  passes: string[]
  theme: LightTheme
}

export type DesignCheck = UnreadableDesign | CheckedDesign

export type DarkParamsSource = "default" | "agent" | "yours"

export interface SavedBrand {
  designMd: string
  theme: LightTheme
  name: string
  /** Only the values someone chose. The rest follow the defaults. */
  darkParams: DarkChoices
  darkParamsSource: DarkParamsSource
  darkOverrides: DarkOverrides
}
