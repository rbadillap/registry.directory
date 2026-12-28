"use client"

import { startTransition } from "react"
import { useRouter } from "next/navigation"
import { ErrorScreen } from "@/components/error-screen"

export default function PageError({ reset }: { error: Error; reset: () => void }) {
  const router = useRouter()
  return (
    <ErrorScreen
      onRetry={() =>
        startTransition(() => {
          router.refresh()
          reset()
        })
      }
    />
  )
}
