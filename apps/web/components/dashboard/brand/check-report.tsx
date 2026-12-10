"use client"

import { useEffect, useRef } from "react"
import { Check, TriangleAlert, X } from "lucide-react"
import type { CheckedPair } from "@workspace/brand/dark"
import { toHex } from "@workspace/brand/color"
import type { ThemeColors, ThemeToken } from "@workspace/brand/theme"
import type { BrandFinding, DiffLine, UnreadableDesign } from "@/lib/brand/types"
import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"

type Tone = "success" | "warning" | "danger"

const TONES: Record<Tone, string> = {
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
}

export function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap tabular-nums",
        TONES[tone]
      )}
    >
      {children}
    </span>
  )
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** The answer first. It takes focus when a check ends, so nobody has to look for it. */
function Verdict({ tone, title, text }: { tone: Tone; title: string; text: string }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  const Icon = { success: Check, warning: Check, danger: TriangleAlert }[tone]
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden="true" className={cn("grid size-9 shrink-0 place-items-center rounded-lg", TONES[tone])}>
        <Icon className="size-5" />
      </span>
      <div>
        <h2 ref={heading} tabIndex={-1} className="type-title text-balance outline-none">{title}</h2>
        <p className="text-sm text-pretty text-muted-foreground">{text}</p>
      </div>
    </div>
  )
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t py-4">
      <h3 className="type-label px-5 pb-2 text-muted-foreground">{title}</h3>
      {children}
    </section>
  )
}

function Diff({ lines }: { lines: DiffLine[] }) {
  if (lines.length === 0) return null
  return (
    <pre
      tabIndex={0}
      aria-label="Suggested change"
      className="mt-2.5 overflow-x-auto rounded-md border bg-secondary/60 px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {lines.map(({ sign, text }, index) => (
        <span key={index} className={cn("block w-max", sign === "-" ? "text-danger" : "text-success")}>
          {sign} {text}
        </span>
      ))}
    </pre>
  )
}

function Explanation({ why, fix, diff }: { why: string; fix: string; diff: DiffLine[] }) {
  return (
    <>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Why</dt>
        <dd className="min-w-0 text-pretty break-words">{why}</dd>
        <dt className="text-muted-foreground">Fix</dt>
        <dd className="min-w-0 text-pretty break-words">{fix}</dd>
      </dl>
      <Diff lines={diff} />
    </>
  )
}

function Finding({ finding }: { finding: BrandFinding }) {
  return (
    <li className="grid grid-cols-[4px_minmax(0,1fr)] gap-3.5 px-5 py-2.5">
      <span
        aria-hidden="true"
        className={cn("rounded-full", finding.severity === "error" ? "bg-danger" : "bg-warning")}
      />
      <div className="min-w-0">
        <h4 className="text-sm font-semibold text-pretty break-words">{finding.title}</h4>
        <p className="type-meta break-words text-muted-foreground">
          {finding.path} · {finding.rule}
        </p>
        <Explanation {...finding} />
      </div>
    </li>
  )
}

export function Report({
  findings,
  passes,
  pairs,
  light,
  dark,
}: {
  findings: BrandFinding[]
  passes: string[]
  pairs: CheckedPair[]
  light: ThemeColors
  dark: ThemeColors
}) {
  const errors = findings.filter((f) => f.severity === "error")
  const warnings = findings.filter((f) => f.severity === "warning")
  const low = pairs.filter((p) => !p.pass).length
  const suggestions = plural(warnings.length, "suggestion", "suggestions")

  const verdict =
    errors.length > 0
      ? {
          tone: "danger" as const,
          title: `${plural(errors.length, "thing", "things")} to fix before saving`,
          text: "Fix them in your file and drop it again. Your preview updates as soon as it's fixed.",
        }
      : warnings.length > 0
        ? {
            tone: "warning" as const,
            title: `Ready to save, ${suggestions}`,
            text: `You can save now and look at ${warnings.length === 1 ? "it" : "them"} later.`,
          }
        : {
            tone: "success" as const,
            title: "Ready to save",
            text: low > 0 ? "Your file is fine. Some colors are hard to read, see below." : "Everything checks out.",
          }

  return (
    <section aria-label="What we found" className="overflow-hidden rounded-xl border bg-card">
      <header className="grid gap-3 p-5">
        <Verdict key={verdict.title} {...verdict} />
        <div className="flex flex-wrap gap-1.5">
          {errors.length > 0 && <Pill tone="danger">{errors.length} to fix</Pill>}
          {warnings.length > 0 && <Pill tone="warning">{suggestions}</Pill>}
          {passes.length > 0 && (
            <Pill tone="success">{plural(passes.length, "looks good", "look good")}</Pill>
          )}
        </div>
      </header>

      {errors.length > 0 && (
        <Group title="Fix before saving">
          <ul>{errors.map((f, i) => <Finding key={i} finding={f} />)}</ul>
        </Group>
      )}
      {warnings.length > 0 && (
        <Group title="Suggestions">
          <ul>{warnings.map((f, i) => <Finding key={i} finding={f} />)}</ul>
        </Group>
      )}
      <Group title="Contrast in your theme">
        <ContrastTable pairs={pairs} light={light} dark={dark} />
      </Group>
      {passes.length > 0 && (
        <Group title="Looks good">
          <ul className="grid gap-1.5 px-5 text-sm">
            {passes.map((text) => (
              <li key={text} className="flex gap-2">
                <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                <span className="min-w-0 break-words">{text}</span>
              </li>
            ))}
          </ul>
        </Group>
      )}
    </section>
  )
}

/** Contrast on its own, for brands that didn't come from a file. */
export function ContrastPanel(props: { pairs: CheckedPair[]; light: ThemeColors; dark: ThemeColors }) {
  return (
    <section aria-labelledby="contrast-title" className="overflow-hidden rounded-xl border bg-card py-5">
      <h2 id="contrast-title" className="type-title px-5 pb-3">Contrast in your theme</h2>
      <ContrastTable {...props} />
    </section>
  )
}

const ALWAYS_SHOWN: readonly [ThemeToken, ThemeToken, string][] = [
  ["foreground", "background", "Body text"],
  ["primary-foreground", "primary", "Buttons"],
  ["secondary-foreground", "secondary", "Secondary"],
  ["accent-foreground", "accent", "Highlights"],
  ["muted-foreground", "background", "Quiet text"],
]

const OTHER_NAMES: Partial<Record<ThemeToken, string>> = {
  "card-foreground": "Text on cards",
  "popover-foreground": "Text in menus",
  "muted-foreground": "Quiet text",
  destructive: "Error text",
  primary: "Main color on the page",
  input: "Field outlines",
  ring: "Focus outline",
}

/** The pairs people recognise, plus any other that doesn't pass, so none is hidden. */
function ContrastTable({
  pairs,
  light,
  dark,
}: {
  pairs: CheckedPair[]
  light: ThemeColors
  dark: ThemeColors
}) {
  const find = (mode: "light" | "dark", fg: ThemeToken, bg: ThemeToken) =>
    pairs.find((p) => p.mode === mode && p.foreground === fg && p.background === bg)!
  const isShown = (p: CheckedPair) => ALWAYS_SHOWN.some(([fg, bg]) => fg === p.foreground && bg === p.background)
  const others = pairs.filter(
    (p, index) =>
      !isShown(p) &&
      !p.pass &&
      pairs.findIndex((q) => !q.pass && q.foreground === p.foreground && q.background === p.background) === index
  )
  const rows: [ThemeToken, ThemeToken, string][] = [
    ...ALWAYS_SHOWN,
    ...others.map((p): [ThemeToken, ThemeToken, string] => [
      p.foreground,
      p.background,
      `${OTHER_NAMES[p.foreground] ?? p.foreground} (${p.background})`,
    ]),
  ]

  return (
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr className="type-meta text-left text-muted-foreground">
          <th scope="col" className="w-[31%] pl-5 font-normal sm:w-[26%]"><span className="sr-only">Where</span></th>
          <th scope="col" className="pl-2 font-normal">Light</th>
          <th scope="col" className="pl-2 font-normal">Dark</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([fg, bg, label]) => (
          <tr key={`${fg}-${bg}`}>
            <th scope="row" className="py-2 pl-5 text-left align-top font-normal text-pretty break-words">
              {label}
            </th>
            <ContrastCell pair={find("light", fg, bg)} colors={light} />
            <ContrastCell pair={find("dark", fg, bg)} colors={dark} last />
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function ContrastCell({ pair, colors, last }: { pair: CheckedPair; colors: ThemeColors; last?: boolean }) {
  const [color, background] = [colors[pair.foreground], colors[pair.background]]
  const need = `${pair.threshold}:1`
  return (
    <td className={cn("py-2 pl-2 align-top", last && "pr-4")}>
      <div className="grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)]">
        <span
          aria-hidden="true"
          title={`${toHex(color)} on ${toHex(background)}`}
          className="grid h-10 w-11 place-items-center rounded-md border font-semibold"
          style={{ color, background }}
        >
          Aa
        </span>
        <span className="grid content-start justify-items-start gap-1">
          <span className="type-meta text-muted-foreground tabular-nums">
            <span className="whitespace-nowrap">{pair.wcag.toFixed(1)}:1</span>
          </span>
          {pair.pass ? (
            <Pill tone="success">Passes</Pill>
          ) : (
            <>
              <Pill tone="warning">Low</Pill>
              <span className="type-meta text-muted-foreground">Needs {need}</span>
            </>
          )}
        </span>
      </div>
    </td>
  )
}

export function UnreadableReport({
  result,
  onOpenSample,
}: {
  result: UnreadableDesign
  onOpenSample: () => void
}) {
  return (
    <section aria-label="What we found" className="overflow-hidden rounded-xl border bg-card">
      <header className="p-5">
        <Verdict key={result.reason} tone="danger" title="We couldn't read this file" text={result.reason} />
      </header>
      <div className="grid grid-cols-[4px_minmax(0,1fr)] gap-3.5 border-t p-5">
        <span aria-hidden="true" className="rounded-full bg-danger" />
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <X aria-hidden="true" className="size-4 text-danger" /> {result.title}
          </h3>
          <Explanation {...result} />
          <Button variant="outline" size="sm" className="mt-4" onClick={onOpenSample}>
            Open the sample
          </Button>
        </div>
      </div>
    </section>
  )
}
