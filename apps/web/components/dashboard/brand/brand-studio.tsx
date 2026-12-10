"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Check, Download, FileText, Paintbrush, Shapes } from "lucide-react"
import { check, parseDarkParams, sameChoices, sameOverrides, suggest } from "@workspace/brand/dark"
import { designTokens, writeDesignMd, type DesignInput } from "@workspace/brand/design"
import { toLightTheme, type LightTheme } from "@workspace/brand/theme"
import type { BrandFinding, DarkParamsSource, SavedBrand } from "@/lib/brand/types"
import { Button } from "@workspace/ui/components/button"
import { cn } from "@workspace/ui/lib/utils"
import {
  DEFAULT_PRESET_DRAFT,
  DEFAULT_SCRATCH_DRAFT,
  PresetForm,
  presetInput,
  ScratchForm,
  scratchInput,
} from "./brand-forms"
import { BrandPreview } from "./brand-preview"
import { ContrastPanel, Report, UnreadableReport } from "./check-report"
import { DarkControls, DEFAULT_DARK, type DarkSettings } from "./dark-controls"
import { downloadText } from "./download"
import { Importer } from "./importer"
import { errorMessage, OFFLINE, useDesignCheck } from "./use-design-check"

type Way = "import" | "preset" | "scratch"

const WAYS = [
  { value: "import", label: "Import DESIGN.md", text: "Bring the file you already have.", icon: FileText },
  { value: "preset", label: "Start from a shadcn preset", text: "Pick shadcn’s colors and type.", icon: Shapes },
  { value: "scratch", label: "Start from scratch", text: "Choose your colors, fonts and corners.", icon: Paintbrush },
] as const satisfies readonly { value: Way; label: string; text: string; icon: unknown }[]

/** The brand on screen, wherever it came from. */
interface Draft {
  designMd: string
  name: string
  theme: LightTheme
  /** Null when it didn't come from a file we checked. */
  report: { findings: BrandFinding[]; passes: string[] } | null
}

function written(input: DesignInput): Draft {
  const tokens = designTokens(input)
  return { designMd: writeDesignMd(input), name: tokens.name, theme: toLightTheme(tokens), report: null }
}

const settingsOf = (brand: SavedBrand): DarkSettings => ({
  choices: brand.darkParams,
  overrides: brand.darkOverrides,
})

const isSame = (a: DarkSettings, b: DarkSettings) =>
  sameChoices(a.choices, b.choices) && sameOverrides(a.overrides, b.overrides)

export function BrandStudio({
  handle,
  initialBrand,
  canEdit,
}: {
  handle: string
  initialBrand: SavedBrand | null
  canEdit: boolean
}) {
  const [brand, setBrand] = useState(initialBrand)
  const [creating, setCreating] = useState(initialBrand === null)
  const [way, setWay] = useState<Way>("import")
  const [sampleOpen, setSampleOpen] = useState(false)
  const [presetDraft, setPresetDraft] = useState(DEFAULT_PRESET_DRAFT)
  const [scratchDraft, setScratchDraft] = useState(DEFAULT_SCRATCH_DRAFT)
  const [dark, setDark] = useState<DarkSettings>(initialBrand ? settingsOf(initialBrand) : DEFAULT_DARK)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [justSaved, setJustSaved] = useState(false)
  const checker = useDesignCheck(handle)
  const checkResult = checker.state.status === "done" ? checker.state.result : null

  const draft = useMemo((): Draft | null => {
    if (!creating) return brand && { ...brand, report: null }
    if (way === "preset") return written(presetInput(presetDraft))
    if (way === "scratch") return written(scratchInput(scratchDraft))
    if (checker.state.status !== "done" || checker.state.result.status !== "checked") return null
    const { name, theme, findings, passes } = checker.state.result
    return { designMd: checker.state.file.text, name, theme, report: { findings, passes } }
  }, [creating, brand, way, presetDraft, scratchDraft, checker.state])

  const light = draft?.theme.colors
  const suggestion = useMemo(
    () =>
      light
        ? suggest({ light, params: parseDarkParams(dark.choices), overrides: dark.overrides })
        : null,
    [light, dark]
  )
  const darkColors = suggestion?.dark
  const pairs = useMemo(
    () => (light && darkColors ? check({ light, dark: darkColors }) : []),
    [light, darkColors]
  )

  // A new brand starts from the suggested dark mode: the last one's pinned
  // colors have nothing to do with it.
  const startFresh = () => {
    setDark(DEFAULT_DARK)
    setSaveError(null)
    setJustSaved(false)
  }
  useEffect(() => {
    if (creating && checker.state.status === "checking") {
      setDark(DEFAULT_DARK)
      setSaveError(null)
    }
  }, [creating, checker.state.status])

  const chooseWay = (next: Way) => {
    if (next === way) return
    setWay(next)
    startFresh()
  }

  const hasErrors = draft?.report?.findings.some((f) => f.severity === "error") ?? false
  const saved = brand && !creating ? settingsOf(brand) : null
  const changed = saved === null || !isSame(dark, saved)
  const darkSource: DarkParamsSource =
    !changed && brand ? brand.darkParamsSource : isSame(dark, DEFAULT_DARK) ? "default" : "yours"

  async function save() {
    if (!draft || saving) return
    setSaving(true)
    setSaveError(null)
    try {
      const response = await fetch(`/api/dashboard/${handle}/brand`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          designMd: draft.designMd,
          darkParams: dark.choices,
          darkOverrides: dark.overrides,
        }),
      })
      if (!response.ok) {
        setSaveError(await errorMessage(response))
        return
      }
      const result = (await response.json()) as { brand: SavedBrand }
      setBrand(result.brand)
      setDark(settingsOf(result.brand))
      setCreating(false)
      setJustSaved(true)
      checker.clear()
    } catch {
      setSaveError(OFFLINE)
    } finally {
      setSaving(false)
    }
  }

  if (!canEdit && !brand) {
    return (
      <>
        <Heading>Brand</Heading>
        <p className="max-w-prose text-pretty text-muted-foreground">
          {handle} doesn&rsquo;t have a brand yet. Ask an Owner of {handle} to create it.
        </p>
      </>
    )
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Heading>
            {!creating ? "Your brand" : way === "import" ? "Import your DESIGN.md" : "Create your brand"}
          </Heading>
          {!creating && (
            <p className="mt-1 text-sm text-pretty text-muted-foreground">
              Private to your team{canEdit ? "" : `. Ask an Owner of ${handle} to change it`}.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {creating && way === "import" && (
            <Button
              variant="outline"
              size="sm"
              aria-expanded={sampleOpen}
              aria-controls={sampleOpen ? "sample-design-md" : undefined}
              onClick={() => setSampleOpen(!sampleOpen)}
            >
              {sampleOpen ? "Hide the sample" : "Get a sample DESIGN.md"}
            </Button>
          )}
          {creating && brand && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                checker.clear()
                startFresh()
                setDark(settingsOf(brand))
                setCreating(false)
              }}
            >
              Keep my current brand
            </Button>
          )}
          {!creating && brand && (
            <>
              <Button variant="outline" size="sm" onClick={() => downloadText("DESIGN.md", brand.designMd)}>
                <Download aria-hidden="true" /> DESIGN.md
              </Button>
              {canEdit && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    startFresh()
                    setCreating(true)
                  }}
                >
                  Edit
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {justSaved && !creating && <SavedMessage />}

      {creating && <WayPicker value={way} onChange={chooseWay} />}
      {creating && way === "import" && (
        <Importer checker={checker} sampleOpen={sampleOpen} onSampleOpenChange={setSampleOpen} />
      )}
      {creating && way === "import" && checkResult?.status === "unreadable" && (
        <UnreadableReport result={checkResult} onOpenSample={() => setSampleOpen(true)} />
      )}

      {draft && light && suggestion && darkColors && (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            {/* In one column, the preview goes between what changes it and the
                contrast table, so it stays in sight. */}
            <div className="grid min-w-0 gap-5 max-xl:contents">
              {creating && way === "preset" && (
                <PresetForm value={presetDraft} onChange={setPresetDraft} />
              )}
              {creating && way === "scratch" && (
                <ScratchForm value={scratchDraft} onChange={setScratchDraft} />
              )}
              <div className={cn("min-w-0", !draft.report && "max-xl:order-last")}>
                {draft.report ? (
                  <Report {...draft.report} pairs={pairs} light={light} dark={darkColors} />
                ) : (
                  <ContrastPanel pairs={pairs} light={light} dark={darkColors} />
                )}
              </div>
            </div>
            <div className="grid min-w-0 gap-5">
              <BrandPreview name={draft.name} theme={draft.theme} dark={darkColors} darkSource={darkSource} />
              {canEdit && (
                <DarkControls
                  value={dark}
                  light={light}
                  dark={darkColors}
                  notes={suggestion.notes}
                  canReset={!isSame(dark, DEFAULT_DARK)}
                  onChange={(next) => {
                    setDark(next)
                    setJustSaved(false)
                  }}
                  onReset={() => {
                    setDark(DEFAULT_DARK)
                    setJustSaved(false)
                  }}
                />
              )}
            </div>
          </div>

          {canEdit && changed && (
            <div className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-xl border bg-card p-3 pl-5 shadow-lg">
              <div className="min-w-0 flex-1 basis-32 text-sm text-pretty">
                {saveError ? (
                  <p role="alert" className="text-danger">{saveError}</p>
                ) : (
                  <p className="text-muted-foreground">{saveNote({ hasErrors, creating, replaces: brand !== null })}</p>
                )}
              </div>
              <Button
                onClick={save}
                disabled={hasErrors || saving}
                className="h-10 min-w-32 motion-safe:enabled:active:scale-[0.96]"
              >
                {saving ? "Saving…" : creating ? "Save brand" : "Save changes"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}

function saveNote({
  hasErrors,
  creating,
  replaces,
}: {
  hasErrors: boolean
  creating: boolean
  replaces: boolean
}): string {
  if (hasErrors) return "Fix the errors in your file to save it."
  if (!creating) return "You changed your dark mode."
  return replaces ? "This replaces your team’s current brand." : "Only your team can see it."
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h1 className="type-section text-balance">{children}</h1>
}

function SavedMessage() {
  const message = useRef<HTMLDivElement>(null)
  useEffect(() => {
    message.current?.focus()
    message.current?.scrollIntoView({ block: "nearest" })
  }, [])
  return (
    <div
      ref={message}
      tabIndex={-1}
      role="status"
      className="flex scroll-mt-4 items-center gap-3 rounded-xl bg-success-soft p-4 text-success outline-none"
    >
      <Check aria-hidden="true" className="size-5 shrink-0" />
      <p className="text-sm text-pretty">
        <span className="font-semibold">Saved.</span>
      </p>
    </div>
  )
}

function WayPicker({ value, onChange }: { value: Way; onChange: (way: Way) => void }) {
  return (
    <fieldset>
      <legend className="sr-only">How do you want to create your brand?</legend>
      <div className="grid gap-2 lg:grid-cols-3">
        {WAYS.map(({ value: way, label, text, icon: Icon }) => (
          <label
            key={way}
            className="relative flex cursor-pointer items-start gap-3 rounded-xl border bg-card p-4 outline-offset-2 transition-[border-color,background-color] duration-150 hover:border-foreground/40 has-checked:border-foreground has-checked:bg-secondary has-focus-visible:outline-2 has-focus-visible:outline-foreground"
          >
            <input
              type="radio"
              name="way"
              value={way}
              checked={value === way}
              onChange={() => onChange(way)}
              className="peer absolute inset-0 cursor-pointer opacity-0"
            />
            <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span className="grid gap-0.5 pr-5">
              <span className="text-sm font-semibold">{label}</span>
              <span className="text-xs text-pretty text-muted-foreground">{text}</span>
            </span>
            <Check aria-hidden="true" className="absolute top-4 right-4 hidden size-4 peer-checked:block" />
          </label>
        ))}
      </div>
    </fieldset>
  )
}
