"use client"

import type { CSSProperties } from "react"
import { THEME_TOKENS, type LightTheme, type ThemeColors } from "@workspace/brand/theme"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@workspace/ui/components/card"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"
import type { DarkParamsSource } from "@/lib/brand/types"
import { Palette } from "./palette"
import { useBrandFonts } from "./use-brand-fonts"

const DARK_LABELS: Record<DarkParamsSource, string> = {
  default: "Suggested from your palette",
  agent: "Suggested by your agent",
  yours: "Yours",
}

export function BrandPreview({
  name,
  theme,
  dark,
  darkSource,
}: {
  name: string
  theme: LightTheme
  dark: ThemeColors
  darkSource: DarkParamsSource
}) {
  const fonts = useBrandFonts(theme.fonts.heading, theme.fonts.body)
  return (
    <section aria-labelledby="preview-title" className="overflow-hidden rounded-xl border bg-card">
      <Palette colors={theme.colors} className="h-2" />
      <header className="grid gap-1 p-5">
        <h2 id="preview-title" className="type-title text-balance break-words">{name} on real components</h2>
        <p className="text-sm text-pretty text-muted-foreground">
          This is how your shadcn components look with this theme.
        </p>
        {fonts.hasFonts && (
          <div className="mt-3 grid gap-2 rounded-lg border p-3 text-sm sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="grid gap-1 text-pretty text-muted-foreground">
              <p>
                This loads your brand&rsquo;s fonts from Google Fonts. Google will see their names, your IP address
                and basic browser details.
              </p>
              <p>Without them, this preview may look different.</p>
            </div>
            <Button variant="outline" size="sm" onClick={fonts.load} disabled={fonts.loaded}>
              {fonts.loaded ? "Brand fonts loaded" : "Load brand fonts"}
            </Button>
          </div>
        )}
      </header>
      <div className="grid border-t sm:grid-cols-2">
        <Stage mode="light" label="Light" theme={theme} colors={theme.colors} />
        <Stage mode="dark" label={`Dark · ${DARK_LABELS[darkSource]}`} theme={theme} colors={dark} />
      </div>
      <Sources theme={theme} />
    </section>
  )
}

const stack = (font: string | null) => (font ? `"${font}", system-ui, sans-serif` : "system-ui, sans-serif")

/** The real components, with the brand's variables instead of the site's. */
function Stage({
  mode,
  label,
  theme,
  colors,
}: {
  mode: "light" | "dark"
  label: string
  theme: LightTheme
  colors: ThemeColors
}) {
  const style = {
    ...Object.fromEntries(THEME_TOKENS.map((token) => [`--${token}`, colors[token]])),
    "--radius": theme.radius,
    fontFamily: stack(theme.fonts.body),
    colorScheme: mode,
  } as CSSProperties

  return (
    // "dark" turns on the components' dark styles; data-preview keeps the light
    // side light on a dark page.
    <div data-preview={mode} className={mode === "dark" ? "dark" : undefined}>
      <div style={style} className="grid h-full content-start gap-4 bg-background p-5 text-foreground">
        <p className="font-mono text-[0.6875rem] leading-snug text-muted-foreground">{label}</p>
        {/* A picture of the brand: nothing in it does anything. Its colors
            change at once, so a fade never shows contrast that isn't real. */}
        <div inert className="grid [&_*]:transition-none!">
          <Card className="gap-4 py-5">
            <CardHeader className="gap-3 px-5">
              <div className="flex flex-wrap gap-2">
                <Badge className="bg-primary text-primary-foreground">New</Badge>
                <Badge className="bg-accent text-accent-foreground">Beta</Badge>
                <Badge variant="outline" className="text-foreground">v2.1</Badge>
              </div>
              <CardTitle
                className="text-xl leading-tight text-balance"
                style={{ fontFamily: stack(theme.fonts.heading) }}
              >
                Plan your next release
              </CardTitle>
              <CardDescription className="text-pretty">
                Invite your team and ship the first version this week.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 px-5">
              <Input placeholder="you@company.com" aria-label={`Email, ${mode} preview`} />
              <div className="flex flex-wrap gap-2">
                <Button>Get started</Button>
                <Button variant="secondary">Learn more</Button>
                <Button variant="outline">Cancel</Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}

function Sources({ theme }: { theme: LightTheme }) {
  const fromFile = THEME_TOKENS.filter((token) => theme.sources[token] !== null).length
  const derived = THEME_TOKENS.length - fromFile
  return (
    <div className="grid gap-3 border-t p-5">
      <p className="text-sm text-pretty">
        <span className="font-semibold">We filled {derived} colors from your palette</span> and took{" "}
        {fromFile} straight from your file. Dashed ones are ours; check them in the preview.
      </p>
      <ul className="flex flex-wrap gap-1.5">
        {THEME_TOKENS.map((token) => {
          const source = theme.sources[token]
          return (
            <li
              key={token}
              title={source ? `From ${source}` : "Filled from your palette"}
              className={cn(
                "type-meta inline-flex items-center gap-1.5 rounded-full border-[1.5px] py-1 pr-2.5 pl-1",
                source
                  ? "border-solid border-foreground/20 bg-secondary"
                  : "border-dashed border-foreground/50"
              )}
            >
              <span
                aria-hidden="true"
                className="size-4.5 rounded-full border border-foreground/20"
                style={{ background: theme.colors[token] }}
              />
              {token}
              <span className="sr-only">{source ? `, from ${source}` : ", filled from your palette"}</span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
