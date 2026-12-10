// The one event a check records. It's built from the same findings the person
// sees, so the two always agree, and it has nothing from the file: only counts
// and rule names from our own lists.

import { isSample } from "./sample.ts"
import { UNREADABLE_RULE, type DesignCheck, type Rule } from "./types.ts"

export interface CheckEvent {
  name: "upload_checked"
  props: { errors: number; warnings: number; rules: (Rule | typeof UNREADABLE_RULE)[] }
}

/**
 * The event for a check, or null for our unchanged sample, however it got
 * here: checking the sample says nothing about people's own files. The text is
 * only compared in memory.
 */
export function checkEvent(designMd: string, result: DesignCheck): CheckEvent | null {
  if (isSample(designMd)) return null
  if (result.status === "unreadable") {
    return { name: "upload_checked", props: { errors: 1, warnings: 0, rules: [UNREADABLE_RULE] } }
  }
  const errors = result.findings.filter((finding) => finding.severity === "error").length
  return {
    name: "upload_checked",
    props: {
      errors,
      warnings: result.findings.length - errors,
      rules: [...new Set(result.findings.map((finding) => finding.rule))],
    },
  }
}
