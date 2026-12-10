"use client"

import { useEffect, useId, useRef, useState } from "react"
import { Check, Copy, Download } from "lucide-react"
import { SAMPLE_DESIGN_MD, SAMPLE_FILE_NAME } from "@/lib/brand/sample"
import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"
import { downloadText } from "./download"
import type { CheckState, useDesignCheck } from "./use-design-check"

type Checker = ReturnType<typeof useDesignCheck>

export function Importer({
  checker,
  sampleOpen,
  onSampleOpenChange,
}: {
  checker: Checker
  sampleOpen: boolean
  onSampleOpenChange: (open: boolean) => void
}) {
  const { state, checkText } = checker
  const samplePanel = useRef<HTMLElement>(null)

  // Pasting anywhere on the page checks what's pasted, except into a field.
  useEffect(() => {
    function onPaste(event: ClipboardEvent) {
      const target = event.target as HTMLElement | null
      if (target?.closest?.("input, textarea, [contenteditable=true]")) return
      const text = event.clipboardData?.getData("text")
      if (!text?.trim().includes("\n")) return
      event.preventDefault()
      void checkText(text, "Pasted DESIGN.md")
    }
    document.addEventListener("paste", onPaste)
    return () => document.removeEventListener("paste", onPaste)
  }, [checkText])

  useEffect(() => {
    if (sampleOpen) samplePanel.current?.focus()
  }, [sampleOpen])

  const trySample = () => {
    onSampleOpenChange(false)
    void checkText(SAMPLE_DESIGN_MD, SAMPLE_FILE_NAME)
  }

  // Once there's an answer, the file shrinks to a row so the answer comes first.
  const answered = state.status === "done"

  return (
    <div className="grid gap-4">
      <div className={cn("grid gap-4", !answered && "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]")}>
        <DropZone checker={checker} onUseSample={trySample} />
        <aside
          aria-labelledby="about-design-md"
          hidden={answered}
          className="grid content-start gap-4 rounded-xl border bg-secondary/60 p-5 [&[hidden]]:hidden"
        >
          <h2 id="about-design-md" className="type-title">What&rsquo;s a DESIGN.md?</h2>
          <p className="text-sm text-pretty text-foreground-secondary">
            One file that describes your brand: colors, type, radius and spacing as exact values,
            plus a few paragraphs on how to use them. People read it, and so do coding agents.
          </p>
          <ol className="grid gap-3">
            {STEPS.map(([title, text], index) => (
              <li key={title} className="grid grid-cols-[1.5rem_1fr] gap-2.5 text-sm">
                <span
                  aria-hidden="true"
                  className="grid size-6 place-items-center rounded-full border bg-card text-xs font-semibold tabular-nums"
                >
                  {index + 1}
                </span>
                <span>
                  <span className="font-semibold">{title}</span>
                  <span className="block text-pretty text-muted-foreground">{text}</span>
                </span>
              </li>
            ))}
          </ol>
          <p className="border-t pt-3 text-xs text-pretty text-muted-foreground">
            We send your file to our server to check it, but don&rsquo;t save it until you press
            Save. For each check, our usage records include your team, the time, how many problems
            we found and their types. Checks of our unchanged sample aren&rsquo;t included. These
            records never include your file&rsquo;s text, names or colors.
          </p>
          <p className="text-xs text-pretty text-muted-foreground">
            No file?{" "}
            <button
              type="button"
              onClick={() => onSampleOpenChange(true)}
              className="rounded-sm font-medium text-foreground underline underline-offset-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Start from our sample
            </button>
            .
          </p>
        </aside>
      </div>

      {sampleOpen && (
        <section
          ref={samplePanel}
          id="sample-design-md"
          tabIndex={-1}
          aria-labelledby="sample-title"
          className="overflow-hidden rounded-xl border bg-card outline-none"
        >
          <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
            <h3 id="sample-title" className="type-card">Sample DESIGN.md · Harbor</h3>
            <div className="flex flex-wrap gap-2">
              <CopyButton text={SAMPLE_DESIGN_MD} />
              <Button
                variant="outline"
                size="sm"
                onClick={() => downloadText(SAMPLE_FILE_NAME, SAMPLE_DESIGN_MD)}
              >
                <Download aria-hidden="true" /> Download
              </Button>
              <Button size="sm" onClick={trySample}>Try this one</Button>
            </div>
          </header>
          <pre
            tabIndex={0}
            aria-label="Contents of the sample DESIGN.md"
            className="max-h-80 overflow-auto overscroll-contain bg-secondary/60 p-4 font-mono text-xs leading-relaxed whitespace-pre outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            {SAMPLE_DESIGN_MD}
          </pre>
        </section>
      )}

      <p role="status" className="sr-only">{announce(state)}</p>
    </div>
  )
}

const STEPS = [
  ["We check it", "Missing tokens, broken references and text that’s hard to read."],
  ["You see your brand", "On real components, in light and dark, before anything is saved."],
  ["Save it", "Keep it private to your team."],
] as const

function announce(state: CheckState): string {
  return state.status === "checking" ? `Checking ${state.file.name}` : ""
}

function DropZone({ checker, onUseSample }: { checker: Checker; onUseSample: () => void }) {
  const { state, checkFile, checkText } = checker
  const input = useRef<HTMLInputElement>(null)
  const textId = useId()
  const [dragging, setDragging] = useState(false)
  const [pasting, setPasting] = useState(false)
  const [pasted, setPasted] = useState("")
  // Moving over a child leaves and enters again, so count instead of toggling.
  const depth = useRef(0)

  const choose = () => input.current?.click()

  return (
    <div
      onDragEnter={(event) => {
        event.preventDefault()
        depth.current += 1
        setDragging(true)
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => {
        depth.current -= 1
        if (depth.current <= 0) setDragging(false)
      }}
      onDrop={(event) => {
        event.preventDefault()
        depth.current = 0
        setDragging(false)
        const file = event.dataTransfer.files[0]
        if (file) void checkFile(file)
      }}
      className={cn(
        "grid rounded-xl border-[1.5px] bg-card transition-[border-color,background-color] duration-150",
        state.status === "done" ? "px-5 py-4" : "min-h-72 p-6",
        state.status === "empty" ? "border-dashed border-foreground/25" : "content-center",
        dragging && "border-solid border-foreground bg-secondary"
      )}
    >
      <input
        ref={input}
        type="file"
        accept=".md,text/markdown,text/plain"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Cleared so choosing the same file again, once it's fixed, still works.
          event.target.value = ""
          if (file) void checkFile(file)
        }}
      />

      {state.status === "empty" && !pasting && (
        <div className="grid place-content-center justify-items-center gap-4 text-center">
          <FileGlyph
            className={cn(
              "h-17 w-14 transition-transform duration-200 ease-out",
              dragging && "motion-safe:-translate-y-1.5"
            )}
          />
          <div className="grid gap-1">
            <p className="type-title">{dragging ? "Drop it to check it" : "Drop your DESIGN.md here"}</p>
            <p className="text-sm text-pretty text-muted-foreground">
              or paste its contents · one .md file, up to 256 KB
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={choose}>Choose file</Button>
            <Button variant="outline" onClick={onUseSample}>Use the sample</Button>
            <Button variant="ghost" onClick={() => setPasting(true)}>Paste text</Button>
          </div>
        </div>
      )}

      {state.status === "empty" && pasting && (
        <form
          className="grid grid-rows-[auto_1fr_auto] gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            setPasting(false)
            setPasted("")
            void checkText(pasted, "Pasted DESIGN.md")
          }}
        >
          <label htmlFor={textId} className="type-card">Paste your DESIGN.md</label>
          <textarea
            id={textId}
            autoFocus
            spellCheck={false}
            value={pasted}
            onChange={(event) => setPasted(event.target.value)}
            className="min-h-40 w-full resize-y rounded-md border border-foreground/45 bg-background p-3 font-mono text-base leading-relaxed outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-xs"
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={!pasted.trim()}>Check it</Button>
            <Button type="button" variant="ghost" onClick={() => setPasting(false)}>Cancel</Button>
          </div>
        </form>
      )}

      {state.status !== "empty" && (
        <div className="grid gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <FileGlyph className="h-9 w-7 shrink-0" />
              <div className="min-w-0">
                <p className="font-semibold break-words">{state.file.name}</p>
                <p className="text-sm text-muted-foreground tabular-nums">
                  {formatSize(state.file.bytes)} · {statusLabel(state)}
                  {state.status === "done" && (
                    <span className="max-sm:hidden"> · drop a new version here to check it again</span>
                  )}
                </p>
              </div>
            </div>
            {state.status !== "checking" && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={choose}>Replace file</Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    checker.clear()
                    setPasting(false)
                  }}
                >
                  Remove
                </Button>
              </div>
            )}
          </div>

          {state.status === "checking" && (
            <>
              <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-border">
                <div className="h-full w-2/5 rounded-full bg-foreground motion-safe:animate-progress-slide" />
              </div>
              <ul className="grid gap-2 text-sm text-foreground-secondary">
                {["Read the token block", "Check references and contrast", "Build your theme for shadcn"].map(
                  (step, index) => (
                    <li key={step} className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        style={{ animationDelay: `${index * 200}ms` }}
                        className="size-2 rounded-full bg-foreground motion-safe:animate-pulse"
                      />
                      {step}
                    </li>
                  )
                )}
              </ul>
            </>
          )}

          {state.status === "failed" && (
            <div role="alert" className="grid justify-items-start gap-3 rounded-lg bg-danger-soft p-4 text-sm text-danger">
              <p className="text-pretty">{state.message}</p>
              {state.file.text && (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-foreground"
                  onClick={() => void checkText(state.file.text, state.file.name)}
                >
                  Try again
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function statusLabel(state: Exclude<CheckState, { status: "empty" }>): string {
  if (state.status === "checking") return "checking"
  if (state.status === "failed") return "not checked"
  if (state.result.status === "unreadable") return "couldn’t read it"
  return state.result.findings.some((f) => f.severity === "error") ? "needs fixes" : "checked"
}

function formatSize(bytes: number): string {
  return bytes < 1024 ? `${bytes} bytes` : `${(bytes / 1024).toFixed(1)} KB`
}

function FileGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 54 66" fill="none" aria-hidden="true" className={cn("text-foreground", className)}>
      <path
        d="M7 1h29l17 17v40a7 7 0 0 1-7 7H7a6 6 0 0 1-6-6V7a6 6 0 0 1 6-6Z"
        className="fill-secondary stroke-foreground/30"
        strokeWidth="1.5"
      />
      <path d="M36 1v11a6 6 0 0 0 6 6h11" className="stroke-foreground/30" strokeWidth="1.5" />
      <text x="27" y="46" textAnchor="middle" fontSize="11" fontWeight="500" className="fill-current font-mono">
        .md
      </text>
    </svg>
  )
}

function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle")

  useEffect(() => {
    if (state === "idle") return
    const timer = setTimeout(() => setState("idle"), 2000)
    return () => clearTimeout(timer)
  }, [state])

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => {
        navigator.clipboard.writeText(text).then(
          () => setState("copied"),
          () => setState("failed")
        )
      }}
    >
      {state === "copied" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      <span aria-live="polite">
        {{ idle: "Copy", copied: "Copied", failed: "Couldn’t copy" }[state]}
      </span>
    </Button>
  )
}
