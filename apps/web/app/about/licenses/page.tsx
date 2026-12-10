import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { dashboardEnabled } from "@/lib/auth"

// The same notices the dark-mode skill ships next to its scripts, which
// build:skill writes and a test keeps current. The Dashboard shows them here.
const NOTICES = join(process.cwd(), "../../skills/dark-mode/scripts/THIRD_PARTY_LICENSES.txt")

export const metadata: Metadata = {
  title: "Licenses",
  description: "The licenses of the code and values the Dashboard ships from others.",
  robots: { index: false, follow: false },
}

// Behind DASHBOARD_ENABLED, which is read when the page is requested.
export const dynamic = "force-dynamic"

export default function LicensesPage() {
  if (!dashboardEnabled()) notFound()
  const notices = readFileSync(NOTICES, "utf8")

  return (
    <div className="min-h-screen bg-background text-foreground">
      <main className="mx-auto max-w-3xl px-4 py-16 md:py-24">
        <Link
          href="/"
          className="font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
        >
          &larr; Back to directory
        </Link>
        <h1 className="mt-8 mb-4 text-lg font-semibold">Licenses</h1>
        <p className="mb-8 text-sm leading-relaxed text-muted-foreground">
          The Dashboard and the dark-mode skill include code and values from the projects below. These are
          their notices and licenses.
        </p>
        <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-md border p-4 font-mono text-xs leading-relaxed">
          {notices}
        </pre>
      </main>
    </div>
  )
}
