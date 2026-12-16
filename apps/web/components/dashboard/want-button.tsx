"use client"

import { useState } from "react"
import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"
import type { SectionKey, WantFrom } from "@/lib/dashboard/sections"

export const WANT_LABEL = "I want this"
export const WANT_NOTED = "Noted. Thanks."

/**
 * "I want this" on a section that isn't built yet. One click records it for
 * the team; then it says so and stays disabled for this view. Nothing is
 * remembered in the browser.
 */
export function WantButton({
  handle,
  section,
  from,
  label,
  className,
}: {
  handle: string
  section: SectionKey
  from: WantFrom
  /** The section's name, so each button says what it asks for. */
  label: string
  className?: string
}) {
  const [state, setState] = useState<"idle" | "sending" | "noted" | "failed">("idle")
  const noted = state === "noted"

  async function want() {
    setState("sending")
    try {
      const response = await fetch(`/api/dashboard/${handle}/wanted`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section, from }),
      })
      setState(response.ok ? "noted" : "failed")
    } catch {
      setState("failed")
    }
  }

  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={state === "sending" || noted}
        aria-label={noted ? `${label}: ${WANT_NOTED}` : `${WANT_LABEL}: ${label}`}
        onClick={want}
        className="h-8 text-xs"
      >
        {noted ? WANT_NOTED : WANT_LABEL}
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {noted ? WANT_NOTED : state === "failed" ? "That didn't go through. Try again." : ""}
      </span>
    </span>
  )
}
