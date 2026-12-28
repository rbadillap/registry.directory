"use client"

import { startTransition } from "react"
import { useRouter } from "next/navigation"
import { ErrorScreen } from "@/components/error-screen"

// Any page that crashes, inside the site's own layout.
export default function PageError({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter()
  return (
    <ErrorScreen
      onRetry={() =>
        // reset() alone renders the same failed answer again. The refresh asks
        // the server for a new one.
        startTransition(() => {
          router.refresh()
          reset()
        })
      }
    />
  )
}
