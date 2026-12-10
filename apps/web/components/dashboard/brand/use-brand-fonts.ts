"use client"

import { useEffect, useState } from "react"
import { fontKey, fontRequests } from "@/lib/brand/fonts"

/**
 * The brand's fonts from Google Fonts, only after the person asks, and only
 * for this view: the choice lives in this component and is never stored or
 * recorded. If the names change, nothing loads until they ask again. Each
 * family loads on its own, so one Google Fonts doesn't have can't stop the
 * others; that one shows in the system font.
 */
export function useBrandFonts(...families: (string | null)[]) {
  const key = fontKey(...families)
  const [loaded, setLoaded] = useState<string | null>(null)
  const requests = fontRequests(key, loaded)
  const active = requests.length > 0

  useEffect(() => {
    if (!active) return
    const links: HTMLLinkElement[] = []
    let current = true
    const add = (href: string, onerror?: () => void) => {
      const link = document.createElement("link")
      link.rel = "stylesheet"
      link.href = href
      // Don't tell Google Fonts which page, and so which team, is asking.
      link.referrerPolicy = "no-referrer"
      if (onerror) link.onerror = onerror
      document.head.append(link)
      links.push(link)
    }
    for (const { first, fallback } of fontRequests(key, key)) {
      // A family without these weights refuses the request, so ask for its own.
      add(first, () => current && add(fallback))
    }
    return () => {
      current = false
      links.forEach((link) => link.remove())
    }
  }, [key, active])

  return {
    /** Whether there's a font to load at all. */
    hasFonts: key !== "",
    /** Whether the fonts on screen are the ones loaded. */
    loaded: active,
    load: () => setLoaded(key),
  }
}
