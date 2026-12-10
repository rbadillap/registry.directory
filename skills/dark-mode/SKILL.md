---
name: dark-mode
description: Generate a brand's dark mode for a shadcn project from its DESIGN.md (or its CSS), with measured contrast. Use this when someone asks for a dark mode, a .dark block, dark theme colors for their brand, or runs /dark-mode. You decide three parameters from the brand's words; the bundled scripts compute every color and check every pair. Always follow this procedure instead of inventing colors.
---

# Dark mode

You bring the judgment; the scripts bring the numbers. You read the brand and
choose three parameters, each with a one-line reason. The scripts turn them
into colors and measure every pair. You never invent a color value, and you
never call a model from a script.

A dark mode is not the light mode inverted.

## The scripts

They live in `scripts/` next to this file, run with `node`, and print JSON to
stdout. The same inputs always give the same output.

| Script | Input | Output |
|---|---|---|
| `light.mjs` | `--design DESIGN.md` or `--css <file>` | `{ light, derived }`: the light tokens in OKLCH (`background`, `foreground`, `primary`, `primary-foreground`, `secondary`, `accent`, `destructive`, `card`, `muted`, `border`, `input`, `ring`…), and which ones it filled in |
| `suggest.mjs` | `--light light.json --params params.json [--overrides overrides.json]` | `{ dark, notes }`: the same tokens for dark, and what moved and why, including any pair it couldn't pass |
| `check.mjs` | `--light light.json --dark dark.json` | `{ pairs }`: each pair with its mode, WCAG ratio, threshold and pass |

`params.schema.json` holds the three parameters with their ranges and defaults.
`light.mjs` also needs `spec-config.yaml` next to it. Everything in `scripts/`
is generated, so never edit it by hand.

If a script fails, it prints the reason to stderr, prints nothing to stdout and
exits with 1. **Stop at the first failure** and tell the person the reason.
Never continue with the file it was writing: with `>`, that file is left empty.

With `--design`, `light.mjs` maps DESIGN.md colors to shadcn: `primary` →
`primary`, `on-primary` → `primary-foreground`, `on-surface` → `foreground`,
`error` → `destructive`, `tertiary` → `accent`. `background` comes from
`background`, then `surface`, then `neutral`, but `neutral` is only used if its
OKLCH lightness is at least 0.90. The rest is derived, and so is `background`
if none of the three can be used. With `--css` it reads the project's `:root`
blocks, including the ones inside `@layer`, but not the ones inside `@media`,
`@supports` or `@container`.

Thresholds in `check.mjs`, all WCAG contrast ratios: 4.5:1 for all text and 3:1
for UI. It checks the text on each surface, and muted text on every surface
that uses it. Dividers aren't checked.

When the scripts derive or move a color, they aim a little above the minimum:
4.6:1 for text and 3.1:1 for UI. The check still passes at 4.5:1 and 3:1.
For the body text color, they aim for 7:1 if they can. That's our own goal,
not a standard: a pair below 7:1 still passes at 4.5:1.

## Step 1: find the inputs

- **The DESIGN.md:** at the project root, or wherever the person says.
- **The project's CSS:** the `tailwind.css` path in `components.json`.
- No DESIGN.md? Use the CSS: `node scripts/light.mjs --css <file>`.
- Both, and they don't match? Ask the person which one rules. The dark mode
  has to go with the light mode that's actually installed.

Every JSON file in the steps below goes in a temporary folder, never in the
project. The commands call it `$TMP`.

## Step 2: read the brand

From the DESIGN.md front matter, read `colors`, especially `primary`,
`tertiary`, `neutral` and `surface`.

From the prose, read only these sections: Overview (or Brand & Style), Colors,
Elevation & Depth, and Do's and Don'ts. You're looking for words of tone:
"calm", "bold", "warm", "technical", "cinematic"…

## Step 3: decide the three parameters

Each one gets one line of reason that quotes what you read. If the prose says
nothing about tone, use the defaults and say so.

**Brand intensity** (`vividness`, 0.60 to 1.00, default 0.80): how much of the
brand's chroma survives in dark. The chroma is always multiplied by this value,
even when the color already passes, so the default softens the brand.
- Calm, editorial or minimal: 0.60 to 0.75.
- Neutral: 0.80.
- Bold, energetic or playful: 0.85 to 1.00.
- If the brand is already very vivid (OKLCH chroma above 0.18), go one step
  lower: on black it turns neon.
- At 1.00, a brand color stays exact if it passes against the background and
  its own text passes on it.

**Gray tone** (`neutralTint`: hue 0 to 360, default the brand's hue; chroma
0.000 to 0.030, default 0.012).
- "Neutral", "pure" or "technical": chroma 0.
- Most brands: 0.008 to 0.015. A gray with a slight lean toward the brand looks
  intentional.
- "Warm", "earthy" or "tinted": up to 0.030.
- Set `hue` only if you or the person chose one. Otherwise, leave it out of
  `params.json`, and the grays follow the brand's current hue. Never write in a
  hue the scripts calculated.
- If the brand's primary and background are both gray, there's no hue to
  follow. Gray tone then does nothing until someone chooses a hue.

**Darkness** (`depth`: background L 0.13 to 0.22, default 0.16; step between
surfaces 0.03 to 0.06, default 0.04). Card, popover and muted sit one, two and
three steps above the background.
- "Deep", "cinematic" or OLED: 0.13 to 0.15.
- "Soft", "dim" or "low contrast": 0.19 to 0.22.
- If Elevation & Depth describes several layers, raise the step to 0.05 or
  0.06: the dark end needs more separation.

Write the three values to `$TMP/params.json`, with the shape of
`params.schema.json`.

## Step 4: respect what's "Yours"

What the person changed by hand is theirs, and it's never regenerated.

A generated `.dark` block sits between these exact markers. The scripts don't
read or write them: you do. Look for them literally and don't change their
spelling. The start marker is also the parameters header:

```css
/* dark-mode:start vividness=0.8 tint=auto/0.012 depth=0.16/0.04 source=agent */
.dark {
  …
}
/* dark-mode:end */
```

`tint` is the hue and the chroma. Write `auto` when nobody chose a hue, and a
number, as in `tint=250/0.012`, only when the person or their agent chose it.
When you read `auto`, leave `hue` out of the params: it means the brand's
current hue, or no hue if its primary and background are both gray.

If there's a block with markers, in this order:

1. Run `suggest.mjs` with the **old** parameters, the ones in the start marker,
   and the light colors the block was made from. The marker doesn't store
   those colors. If the brand may have changed since then and you can't get
   them back (from git, for example), show the tokens that differ and ask the
   person which ones are theirs. Don't guess: a color that only changed with
   the brand isn't "Yours". Once they've answered, go to 3.
2. If you do have those colors, compare the output with what's in the block.
   Every token that differs was changed by the person: it's "Yours".
3. Write those tokens to `$TMP/overrides.json`.
4. Then run `suggest.mjs` with the **new** parameters and the overrides
   (Step 5).

If there's nothing to keep, still write `$TMP/overrides.json` as `{}`.

A `.dark` block **without** markers belongs entirely to the person. Show the
diff and ask before touching anything.

## Step 5: compute and check

```bash
node scripts/light.mjs --design DESIGN.md > "$TMP/light.json"
node scripts/suggest.mjs --light "$TMP/light.json" --params "$TMP/params.json" --overrides "$TMP/overrides.json" > "$TMP/dark.json"
node scripts/check.mjs --light "$TMP/light.json" --dark "$TMP/dark.json"
```

## Step 6: when a pair doesn't pass

`suggest.mjs` has already tried moving the lightness, without changing the hue.
A brand color's lightness moves only if it doesn't pass against the background
or its own text doesn't pass on it. `notes` says when the lightness moves, and
when a color falls outside the gamut. Show those notes to the person. If a pair
still fails:

- Say so, with the pair, its value and its threshold. Never hide it.
- Offer three ways out: lower Brand intensity, change Darkness, or set that
  color by hand.
- Never change the brand's hue quietly.
- A failing text pair isn't written without the person's OK.
- If the failing token is "Yours", it stays: just point it out.

## Step 7: show the summary before writing

- The three parameters, each with its reason.
- The table of pairs: pass or fail, in light and dark.
- The notes from `suggest.mjs`.
- What's "Yours".
- The diff of the CSS.

## Step 8: write, only with the OK

Write the `.dark` block between `/* dark-mode:start … source=agent */` (with
the new parameters) and `/* dark-mode:end */`, exactly as in Step 4.
Overrides stay inside, exactly as they were.

## Never

- Write to the DESIGN.md.
- Call a model from the scripts.
- Regenerate what's "Yours".
