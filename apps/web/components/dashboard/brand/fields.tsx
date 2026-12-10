"use client"

import { useId } from "react"
import { ChevronDown } from "lucide-react"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"

// Form fields for the brand forms. Native controls on purpose: they bring
// their own keyboard, touch and screen reader support. Their outlines reach
// 3:1, so the fields can be found.

const FIELD = "border-foreground/45"

export function TextField({
  label,
  hint,
  error,
  ...input
}: { label: string; hint?: string; error?: string } & Omit<React.ComponentProps<typeof Input>, "id">) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <Input
        {...input}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
        className={cn(FIELD, "h-10")}
      />
      {note && (
        <p id={`${id}-note`} className={cn("text-xs text-pretty", error ? "text-danger" : "text-muted-foreground")}>
          {note}
        </p>
      )}
    </div>
  )
}

export function SelectField({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string
  hint?: string
  value: string
  options: readonly { value: string; label: string }[]
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <div className="relative">
        <select
          id={id}
          value={value}
          aria-describedby={hint ? `${id}-note` : undefined}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            FIELD,
            "h-10 w-full cursor-pointer appearance-none rounded-md border bg-background pr-9 pl-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm"
          )}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
      </div>
      {hint && <p id={`${id}-note`} className="text-xs text-pretty text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function ColorField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string
  hint?: string
  value: string
  onChange: (value: string) => void
}) {
  const id = useId()
  return (
    <div className="flex items-center gap-3">
      <input
        id={id}
        type="color"
        value={value}
        aria-describedby={hint ? `${id}-note` : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          FIELD,
          "size-11 shrink-0 cursor-pointer rounded-lg border bg-transparent p-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        )}
      />
      <div className="min-w-0">
        <label htmlFor={id} className="text-sm font-medium">
          {label} <span className="type-meta text-muted-foreground uppercase">{value}</span>
        </label>
        {hint && <p id={`${id}-note`} className="text-xs text-pretty text-muted-foreground">{hint}</p>}
      </div>
    </div>
  )
}

export interface Choice<T extends string> {
  value: T
  label: string
  /** A color to show instead of text. */
  color?: string
}

/** One choice out of a few, as radio buttons: swatches when they have colors. */
export function ChoiceField<T extends string>({
  label,
  value,
  choices,
  onChange,
}: {
  label: string
  value: T
  choices: readonly Choice<T>[]
  onChange: (value: T) => void
}) {
  const name = useId()
  const current = choices.find((choice) => choice.value === value)
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium">
        {label} <span className="font-normal text-muted-foreground">{current?.label}</span>
      </legend>
      <div className="flex flex-wrap gap-2">
        {choices.map((choice) => (
          <label
            key={choice.value}
            title={choice.label}
            className={cn(
              "relative grid cursor-pointer place-items-center outline-offset-2 has-focus-visible:outline-2 has-focus-visible:outline-foreground",
              choice.color
                ? "size-10 rounded-full p-1 has-checked:ring-2 has-checked:ring-foreground"
                : "h-10 rounded-md border border-foreground/45 px-3 text-sm has-checked:border-foreground has-checked:bg-foreground has-checked:text-background"
            )}
          >
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={choice.value === value}
              onChange={() => onChange(choice.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {choice.color ? (
              <>
                <span
                  aria-hidden="true"
                  className="pointer-events-none size-full rounded-full border border-foreground/45"
                  style={{ background: choice.color }}
                />
                <span className="sr-only">{choice.label}</span>
              </>
            ) : (
              choice.label
            )}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
