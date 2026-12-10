"use client"

import { useId } from "react"
import { X } from "lucide-react"
import { toHex } from "@workspace/brand/color"
import {
  brandHue,
  darkParamsSchema,
  parseDarkParams,
  THEME_TOKENS,
  type DarkChoices,
  type DarkNote,
  type DarkOverrides,
  type ThemeColors,
  type ThemeToken,
} from "@workspace/brand/dark"
import { Button } from "@workspace/ui/components/button"
import { SelectField } from "./fields"

const { vividness, neutralTint, depth } = darkParamsSchema.properties
const CHROMA = neutralTint.properties.chroma
const LIGHTNESS = depth.properties.background
// People think in darkness and the parameter is lightness, so the slider runs
// the other way.
const FLIP = LIGHTNESS.minimum + LIGHTNESS.maximum

// Slider math leaves values like 0.22000000000000003, which is out of range.
const tidy = (value: number) => Number(value.toFixed(4))

/** Where a value sits in its range, as the percentage people see. */
const percent = (value: number, { minimum, maximum }: { minimum: number; maximum: number }) =>
  Math.round(((value - minimum) / (maximum - minimum)) * 100)

export interface DarkSettings {
  /** Only what the person moved. Whatever is missing follows the defaults. */
  choices: DarkChoices
  overrides: DarkOverrides
}

export const DEFAULT_DARK: DarkSettings = { choices: {}, overrides: {} }

export function DarkControls({
  value,
  light,
  dark,
  notes,
  canReset,
  onChange,
  onReset,
}: {
  value: DarkSettings
  light: ThemeColors
  dark: ThemeColors
  notes: DarkNote[]
  canReset: boolean
  onChange: (value: DarkSettings) => void
  onReset: () => void
}) {
  const { choices, overrides } = value
  // The defaults are filled in to show where each slider is, never to save.
  const params = parseDarkParams(choices)
  const hue = params.neutralTint.hue ?? brandHue(light)
  const choose = (next: DarkChoices) => onChange({ choices: { ...choices, ...next }, overrides })
  const setTint = (next: NonNullable<DarkChoices["neutralTint"]>) =>
    choose({ neutralTint: { ...choices.neutralTint, ...next } })
  const setPin = (token: ThemeToken, color: string | null) => {
    const next = { ...overrides }
    if (color === null) delete next[token]
    else next[token] = color
    onChange({ choices, overrides: next })
  }
  // Pairs that don't pass are in the contrast table.
  const changes = notes.filter((note) => note.kind !== "fails")

  const pinned = THEME_TOKENS.filter((token) => overrides[token] !== undefined)
  const tint = percent(params.neutralTint.chroma, CHROMA)
  // Shown with more color than the grays get, so the hues can be told apart.
  const ramp = (from: string, to: string) => `linear-gradient(to right, ${from}, ${to})`
  const hues = Array.from({ length: 13 }, (_, i) => `oklch(0.62 0.1 ${i * 30})`).join(", ")

  return (
    <section aria-labelledby="dark-title" className="grid gap-5 rounded-xl border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <h2 id="dark-title" className="type-title">Adjust your dark mode</h2>
          <p className="text-sm text-pretty text-muted-foreground">
            The preview changes as you move. Your light colors stay the same.
          </p>
        </div>
        <Button variant="ghost" size="sm" disabled={!canReset} onClick={onReset}>Reset</Button>
      </div>

      <Slider
        label="Brand intensity"
        ends={["Softer", "Your full color"]}
        hint="At 100%, your brand keeps its full intensity. Below that, we soften it for dark screens."
        valueText={params.vividness === 1 ? "100%, full" : `${Math.round(params.vividness * 100)}%`}
        min={vividness.minimum}
        max={vividness.maximum}
        step={0.01}
        value={params.vividness}
        track={ramp(
          `color-mix(in oklch, ${dark.primary} 35%, oklch(0.6 0 0))`,
          dark.primary
        )}
        onChange={(next) => choose({ vividness: tidy(next) })}
      />

      <fieldset className="grid gap-3">
        <legend className="sr-only">Gray tone</legend>
        <Slider
          label="Gray tone"
          ends={["Neutral", "Tinted"]}
          valueText={tint === 0 || hue === null ? "Neutral" : `${tint}%`}
          hint={
            hue === null
              ? "Your brand is gray, so its grays stay neutral until you choose a tint color."
              : undefined
          }
          min={CHROMA.minimum}
          max={CHROMA.maximum}
          step={0.001}
          value={params.neutralTint.chroma}
          track={ramp("oklch(0.62 0 0)", hue === null ? "oklch(0.62 0 0)" : `oklch(0.62 0.08 ${hue})`)}
          onChange={(chroma) => setTint({ chroma: tidy(chroma) })}
        />
        <Slider
          label="Tint color"
          valueText={
            params.neutralTint.hue !== undefined
              ? `${Math.round(params.neutralTint.hue)}°`
              : hue === null
                ? "Not chosen"
                : "Your brand’s"
          }
          min={0}
          max={360}
          step={1}
          value={hue ?? 0}
          disabled={params.neutralTint.chroma === 0}
          track={`linear-gradient(to right, ${hues})`}
          onChange={(next) => setTint({ hue: tidy(next) })}
        />
      </fieldset>

      <Slider
        label="Darkness"
        ends={["Softer", "Deeper"]}
        valueText={`${100 - percent(params.depth.background, LIGHTNESS)}%`}
        min={LIGHTNESS.minimum}
        max={LIGHTNESS.maximum}
        step={0.005}
        value={tidy(FLIP - params.depth.background)}
        track={ramp(`oklch(0.45 0.01 ${hue ?? 0})`, `oklch(0.1 0.01 ${hue ?? 0})`)}
        onChange={(next) => choose({ depth: { ...choices.depth, background: tidy(FLIP - next) } })}
      />

      {changes.length > 0 && (
        <div className="grid gap-1.5 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">What we changed so it works on dark</p>
          <ul className="grid gap-1">
            {changes.map((note) => (
              <li key={`${note.token}-${note.kind}`} className="text-pretty">{note.message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-3 border-t pt-5">
        <SelectField
          label="Pin a color"
          hint="A pinned color stays exactly as you set it, whatever you move above."
          value=""
          onChange={(token) => token && setPin(token as ThemeToken, toHex(dark[token as ThemeToken]))}
          options={[
            { value: "", label: "Choose a color…" },
            ...THEME_TOKENS.filter((token) => !pinned.includes(token)).map((token) => ({
              value: token,
              label: token,
            })),
          ]}
        />
        {pinned.length > 0 && (
          <ul className="grid gap-2">
            {pinned.map((token) => (
              <li key={token} className="flex items-center gap-3 rounded-lg border py-1.5 pr-1.5 pl-2">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-sm">
                  <input
                    type="color"
                    value={toHex(overrides[token]!)}
                    onChange={(event) => setPin(token, event.target.value)}
                    className="size-9 shrink-0 cursor-pointer rounded-md border border-foreground/45 bg-transparent p-0.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  />
                  <span className="truncate">{token}</span>
                </label>
                <span className="type-meta text-muted-foreground uppercase">{toHex(overrides[token]!)}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Unpin ${token}`}
                  onClick={() => setPin(token, null)}
                >
                  <X aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

function Slider({
  label,
  ends,
  hint,
  valueText,
  track,
  onChange,
  ...input
}: {
  label: string
  ends?: readonly [low: string, high: string]
  hint?: string
  valueText: string
  track: string
  min: number
  max: number
  step: number
  value: number
  disabled?: boolean
  onChange: (value: number) => void
}) {
  const id = useId()
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <label htmlFor={id} className="font-medium">{label}</label>
        <span aria-hidden="true" className="type-meta text-muted-foreground tabular-nums">{valueText}</span>
      </div>
      <input
        {...input}
        id={id}
        type="range"
        aria-valuetext={valueText}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        style={{ "--track": track } as React.CSSProperties}
        className="brand-slider"
      />
      {ends && (
        <div aria-hidden="true" className="flex justify-between text-xs text-muted-foreground">
          <span>{ends[0]}</span>
          <span>{ends[1]}</span>
        </div>
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-pretty text-muted-foreground">{hint}</p>
      )}
    </div>
  )
}
