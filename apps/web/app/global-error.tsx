"use client"

import { useEffect } from "react"
import { ErrorScreen } from "@/components/error-screen"
import "@workspace/ui/globals.css"

// The layout itself crashed, so this replaces it: its own <html>, the system's
// fonts, and the theme set by hand because the provider that sets it is gone.
export default function GlobalError() {
  useEffect(() => {
    let theme: string | null = null
    try {
      theme = localStorage.getItem("theme")
    } catch {
      // Storage can be blocked. The system's theme decides.
    }
    const dark =
      theme === "dark" ||
      (theme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches)
    document.documentElement.classList.toggle("dark", dark)
  }, [])

  return (
    <html lang="en">
      <body className="font-sans antialiased">
        <title>This page didn&apos;t load | registry.directory</title>
        <ErrorScreen onRetry={() => window.location.reload()} />
      </body>
    </html>
  )
}
