"use client"

import { CircleAlert } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty"

// What a visitor sees when a page crashes, instead of the framework's screen.
export function ErrorScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <main className="flex items-center justify-center min-h-screen bg-background p-6">
      <Empty className="border-0">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CircleAlert className="text-muted-foreground" />
          </EmptyMedia>
          <EmptyTitle className="text-foreground">This page didn&apos;t load</EmptyTitle>
          <EmptyDescription className="text-muted-foreground">
            Something failed on the way. Try again, or go back to the directory.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={onRetry}>
              Try again
            </Button>
            <Button asChild variant="outline" size="sm">
              {/* A plain link: a full load starts clean after a crash. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/">Back to directory</a>
            </Button>
          </div>
        </EmptyContent>
      </Empty>
    </main>
  )
}
