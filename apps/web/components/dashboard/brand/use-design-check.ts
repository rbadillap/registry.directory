"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { isTooLarge, MAX_DESIGN_BYTES, type DesignCheck } from "@/lib/brand/types"

export interface DesignFile {
  name: string
  text: string
  bytes: number
}

export type CheckState =
  | { status: "empty" }
  | { status: "checking"; file: DesignFile }
  | { status: "done"; file: DesignFile; result: DesignCheck }
  | { status: "failed"; file: DesignFile; message: string }

// A check takes milliseconds. Shown for less than this, it only flickers.
const MIN_CHECKING_MS = 500

const TOO_LARGE: DesignCheck = {
  status: "unreadable",
  reason: "This file is over 256 KB. A DESIGN.md is usually a few KB.",
  title: "Use a smaller file",
  why: "A DESIGN.md holds values and short guidance, so it stays small.",
  fix: "Check that this is the right file. Images and full documents belong somewhere else.",
  diff: [],
}

/** Reads the message our API sends, or says something useful when it can't. */
export async function errorMessage(response: Response): Promise<string> {
  if (response.status === 401) return "You've been signed out. Sign in again in another tab, then try again."
  const body: { message?: string } | null = await response.json().catch(() => null)
  return body?.message ?? "Something went wrong on our side. Try again."
}

export const OFFLINE = "We couldn't reach the server. Check your connection and try again."

/** Checks a DESIGN.md on the server. A new file replaces the one being checked. */
export function useDesignCheck(handle: string) {
  const [state, setState] = useState<CheckState>({ status: "empty" })
  const current = useRef<AbortController | null>(null)

  useEffect(() => () => current.current?.abort(), [])

  const start = useCallback(() => {
    current.current?.abort()
    const controller = new AbortController()
    current.current = controller
    return controller.signal
  }, [])

  const checkText = useCallback(
    async (text: string, name: string) => {
      const signal = start()
      const file = { name, text, bytes: new TextEncoder().encode(text).byteLength }
      if (isTooLarge(text)) {
        setState({ status: "done", file, result: TOO_LARGE })
        return
      }
      setState({ status: "checking", file })
      const shown = new Promise((resolve) => setTimeout(resolve, MIN_CHECKING_MS))

      let next: CheckState
      try {
        const response = await fetch(`/api/dashboard/${handle}/brand/check`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ designMd: text }),
          signal,
        })
        next = response.ok
          ? { status: "done", file, result: (await response.json()) as DesignCheck }
          : { status: "failed", file, message: await errorMessage(response) }
      } catch {
        next = { status: "failed", file, message: OFFLINE }
      }
      await shown
      if (!signal.aborted) setState(next)
    },
    [handle, start]
  )

  const checkFile = useCallback(
    async (file: File) => {
      // Don't read a huge file just to say it's too big.
      if (file.size > MAX_DESIGN_BYTES) {
        start()
        setState({
          status: "done",
          file: { name: file.name, text: "", bytes: file.size },
          result: TOO_LARGE,
        })
        return
      }
      const signal = start()
      try {
        const text = await file.text()
        if (!signal.aborted) await checkText(text, file.name)
      } catch {
        if (signal.aborted) return
        setState({
          status: "failed",
          file: { name: file.name, text: "", bytes: file.size },
          message: "We couldn't open this file. Choose it again.",
        })
      }
    },
    [checkText, start]
  )

  const clear = useCallback(() => {
    start()
    setState({ status: "empty" })
  }, [start])

  return { state, checkText, checkFile, clear }
}
