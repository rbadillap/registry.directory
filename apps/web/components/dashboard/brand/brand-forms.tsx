"use client"

import { useState } from "react"
import type { DesignInput } from "@workspace/brand/design"
import {
  BASE_COLORS,
  COLOR_THEMES,
  decodePreset,
  DEFAULT_PRESET,
  FONTS,
  presetTokens,
  type BaseColorName,
  type FontKey,
  type Preset,
  type RadiusName,
  type ThemeName,
} from "@workspace/brand/presets"
import { Button } from "@workspace/ui/components/button"
import { ChoiceField, ColorField, SelectField, TextField, type Choice } from "./fields"

const title = (name: string) => name[0]!.toUpperCase() + name.slice(1)

function FormPanel({ heading, text, children }: { heading: string; text: string; children: React.ReactNode }) {
  return (
    <section aria-label={heading} className="grid gap-6 rounded-xl border bg-card p-5">
      <div className="grid gap-1">
        <h2 className="type-title">{heading}</h2>
        <p className="text-sm text-pretty text-muted-foreground">{text}</p>
      </div>
      {children}
    </section>
  )
}

// --- from a shadcn preset ---------------------------------------------------

export interface PresetDraft {
  name: string
  preset: Preset
}

export const DEFAULT_PRESET_DRAFT: PresetDraft = {
  name: "My brand",
  preset: { ...DEFAULT_PRESET, theme: "blue" },
}

export function presetInput({ name, preset }: PresetDraft): DesignInput {
  return { name, ...presetTokens(preset) }
}

const BASES: Choice<BaseColorName>[] = (Object.keys(BASE_COLORS) as BaseColorName[]).map((name) => ({
  value: name,
  label: title(name),
}))

const THEMES: Choice<ThemeName>[] = [
  ...(Object.keys(COLOR_THEMES) as (keyof typeof COLOR_THEMES)[]).map((name) => ({
    value: name,
    label: title(name),
    color: COLOR_THEMES[name][0],
  })),
  ...(Object.keys(BASE_COLORS) as BaseColorName[]).map((name) => ({
    value: name,
    label: title(name),
    color: BASE_COLORS[name].primary,
  })),
]

const RADIUS_CHOICES: Choice<RadiusName>[] = [
  { value: "none", label: "None" },
  { value: "small", label: "Small" },
  { value: "default", label: "Default" },
  { value: "large", label: "Large" },
]

const FONT_OPTIONS = (Object.entries(FONTS) as [FontKey, string][])
  .map(([value, label]) => ({ value, label }))
  .sort((a, b) => a.label.localeCompare(b.label))

export function PresetForm({
  value,
  onChange,
}: {
  value: PresetDraft
  onChange: (value: PresetDraft) => void
}) {
  const { preset } = value
  const set = (next: Partial<Preset>) => onChange({ ...value, preset: { ...preset, ...next } })
  const [code, setCode] = useState("")
  const [result, setResult] = useState<"idle" | "used" | "invalid">("idle")

  return (
    <FormPanel heading="Start from a shadcn preset" text="Pick shadcn’s own colors and type, then make them yours.">
      <form
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          const decoded = decodePreset(code)
          setResult(decoded ? "used" : "invalid")
          if (decoded) onChange({ ...value, preset: decoded })
        }}
      >
        <div className="flex items-start gap-2 [&>div]:flex-1">
          <TextField
            label="Have a preset code?"
            hint="Paste the code from ui.shadcn.com. We use its colors, fonts and radius."
            error={result === "invalid" ? "We don’t recognize this code. Copy it again from ui.shadcn.com." : undefined}
            value={code}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            onChange={(event) => {
              setCode(event.target.value)
              setResult("idle")
            }}
          />
          <Button type="submit" variant="outline" className="mt-[1.625rem] h-10" disabled={!code.trim()}>
            Use it
          </Button>
        </div>
        <p role="status" className="text-sm text-success empty:hidden">
          {result === "used" ? "Preset applied." : ""}
        </p>
      </form>

      <TextField
        label="Brand name"
        value={value.name}
        maxLength={60}
        onChange={(event) => onChange({ ...value, name: event.target.value })}
      />
      <ChoiceField label="Color" value={preset.theme} choices={THEMES} onChange={(theme) => set({ theme })} />
      <ChoiceField
        label="Grays"
        value={preset.baseColor}
        choices={BASES}
        onChange={(baseColor) => set({ baseColor })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Headings"
          value={preset.fontHeading}
          options={[{ value: "inherit", label: "Same as text" }, ...FONT_OPTIONS]}
          onChange={(font) => set({ fontHeading: font as Preset["fontHeading"] })}
        />
        <SelectField
          label="Text"
          value={preset.font}
          options={FONT_OPTIONS}
          onChange={(font) => set({ font: font as FontKey })}
        />
      </div>
      <ChoiceField
        label="Corners"
        // Medium and default are the same size in shadcn.
        value={preset.radius === "medium" ? "default" : preset.radius}
        choices={RADIUS_CHOICES}
        onChange={(radius) => set({ radius })}
      />
    </FormPanel>
  )
}

// --- from scratch -----------------------------------------------------------

export interface ScratchDraft {
  name: string
  primary: string
  accent: string
  background: string
  headingFont: string
  bodyFont: string
  radius: number
}

export const DEFAULT_SCRATCH_DRAFT: ScratchDraft = {
  name: "My brand",
  primary: "#3b4cca",
  accent: "#f2c14e",
  background: "#faf9f6",
  headingFont: "Bricolage Grotesque",
  bodyFont: "Inter",
  radius: 10,
}

export function scratchInput(draft: ScratchDraft): DesignInput {
  return {
    name: draft.name,
    colors: { primary: draft.primary, tertiary: draft.accent, neutral: draft.background },
    headingFont: draft.headingFont,
    bodyFont: draft.bodyFont,
    radius: `${draft.radius}px`,
  }
}

const SCRATCH_FONTS = [...new Set([DEFAULT_SCRATCH_DRAFT.headingFont, ...Object.values(FONTS)])]
  .sort((a, b) => a.localeCompare(b))
  .map((name) => ({ value: name, label: name }))

const SCRATCH_RADII: Choice<string>[] = [
  { value: "0", label: "Square" },
  { value: "6", label: "Subtle" },
  { value: "10", label: "Rounded" },
  { value: "16", label: "Soft" },
]

export function ScratchForm({
  value,
  onChange,
}: {
  value: ScratchDraft
  onChange: (value: ScratchDraft) => void
}) {
  const set = (next: Partial<ScratchDraft>) => onChange({ ...value, ...next })
  return (
    <FormPanel
      heading="Start from scratch"
      text="Choose three colors, your fonts and your corners. We work out the rest and write your DESIGN.md."
    >
      <TextField
        label="Brand name"
        value={value.name}
        maxLength={60}
        onChange={(event) => set({ name: event.target.value })}
      />
      <div className="grid gap-4">
        <ColorField
          label="Main color"
          hint="Buttons and links."
          value={value.primary}
          onChange={(primary) => set({ primary })}
        />
        <ColorField
          label="Highlight"
          hint="Badges and anything that should stand out."
          value={value.accent}
          onChange={(accent) => set({ accent })}
        />
        <ColorField
          label="Background"
          hint="The page itself, in light mode."
          value={value.background}
          onChange={(background) => set({ background })}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Headings"
          value={value.headingFont}
          options={SCRATCH_FONTS}
          onChange={(headingFont) => set({ headingFont })}
        />
        <SelectField
          label="Text"
          value={value.bodyFont}
          options={SCRATCH_FONTS}
          onChange={(bodyFont) => set({ bodyFont })}
        />
      </div>
      <ChoiceField
        label="Corners"
        value={String(value.radius)}
        choices={SCRATCH_RADII}
        onChange={(radius) => set({ radius: Number(radius) })}
      />
    </FormPanel>
  )
}
