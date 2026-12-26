---
version: alpha
name: registry.directory
description: The explorer for the shadcn registry ecosystem. Warm paper by day, near-black by night, hairline borders, and no brand colour.
colors:
  primary: "#171717"
  on-primary: "#FCFAF6"
  light:
    background: "#FCFAF6"
    panel: "#FDFCF8"
    foreground: "#0A0A0A"
    foreground-secondary: "#2E2E2E"
    muted-foreground: "#555555"
    foreground-faint: "#AEAEAE"
    primary: "#171717"
    on-primary: "#FCFAF6"
    secondary: "#F2F0EC"
    accent: "#EDEBE7"
    border: "#D9D7D4"
    border-subtle: "#CFCDCA"
    ring: "#A1A1A1"
    included: "#00BC7D"
    included-text: "#009966"
    error: "#E7000B"
  dark:
    background: "#0A0A0A"
    panel: "#080808"
    foreground: "#FAFAFA"
    foreground-secondary: "#C4C4C4"
    muted-foreground: "#A1A1A1"
    foreground-faint: "#3A3A3A"
    primary: "#FAFAFA"
    on-primary: "#171717"
    secondary: "#262626"
    accent: "#262626"
    border: "rgba(255, 255, 255, 0.1)"
    border-subtle: "#2E2E2E"
    ring: "#737373"
    included: "#00D492"
    included-text: "#00D492"
    error: "#FB2C36"
typography:
  section:
    fontFamily: Schibsted Grotesk
    fontSize: 30px
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: -0.02em
  title:
    fontFamily: Schibsted Grotesk
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: -0.02em
  card:
    fontFamily: Schibsted Grotesk
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: -0.02em
  body:
    fontFamily: Schibsted Grotesk
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.43
  body-card:
    fontFamily: Schibsted Grotesk
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
  button:
    fontFamily: Schibsted Grotesk
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.43
  button-outline:
    fontFamily: Schibsted Grotesk
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.43
  button-small:
    fontFamily: Schibsted Grotesk
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.33
  meta:
    fontFamily: Schibsted Grotesk
    fontSize: 11px
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: Schibsted Grotesk
    fontSize: 10px
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: 0.08em
  wordmark:
    fontFamily: IBM Plex Mono
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: -0.02em
  search:
    fontFamily: IBM Plex Mono
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.43
  command:
    fontFamily: IBM Plex Mono
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
  path:
    fontFamily: IBM Plex Mono
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.33
  sm:
    section:
      fontFamily: Schibsted Grotesk
      fontSize: 24px
      fontWeight: 600
      lineHeight: 1.15
      letterSpacing: -0.02em
  image:
    headline:
      fontFamily: Schibsted Grotesk
      fontSize: 72px
      fontWeight: 600
      lineHeight: 1.1
      letterSpacing: -0.02em
    name:
      fontFamily: Schibsted Grotesk
      fontSize: 44px
      fontWeight: 600
      lineHeight: 1.2
      letterSpacing: -0.02em
    body:
      fontFamily: Schibsted Grotesk
      fontSize: 34px
      fontWeight: 400
      lineHeight: 1.4
    label:
      fontFamily: Schibsted Grotesk
      fontSize: 24px
      fontWeight: 400
      lineHeight: 1.4
      letterSpacing: 0.08em
    command:
      fontFamily: IBM Plex Mono
      fontSize: 34px
      fontWeight: 400
      lineHeight: 1.4
rounded:
  none: 0px
  small: 8px
  large: 10px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  card-gap: 12px
  card: 16px
  card-lead: 24px
  column-gap: 32px
  section: 48px
  section-aside: 300px
  page: 1280px
  reading: 672px
  image:
    width: 1200px
    height: 630px
    margin: 64px
    card: 40px
    card-gap: 28px
    avatar: 48px
    avatar-gap: 16px
    border: 2px
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.4, 0, 0.2, 1)
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  icon-swap:
    duration: 300ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  illustration-step:
    duration: 700ms
    delay: 0ms
    timingFunction: cubic-bezier(0.77, 0, 0.175, 1)
components:
  card:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.foreground}"
    typography: "{typography.card}"
    rounded: "{rounded.none}"
    padding: "{spacing.card}"
  card-meta:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.muted-foreground}"
    typography: "{typography.meta}"
  search-field:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.foreground}"
    typography: "{typography.search}"
    rounded: "{rounded.none}"
  tag:
    backgroundColor: "{colors.light.secondary}"
    textColor: "{colors.light.muted-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: 2px 6px
  button-primary:
    backgroundColor: "{colors.light.foreground}"
    textColor: "{colors.light.background}"
    typography: "{typography.button}"
    rounded: "{rounded.large}"
    padding: 0px 20px
    height: 40px
  button-submit:
    backgroundColor: "{colors.light.primary}"
    textColor: "{colors.light.on-primary}"
    typography: "{typography.button-outline}"
    rounded: "{rounded.none}"
    padding: 8px 16px
    height: 36px
  button-outline:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.foreground}"
    typography: "{typography.button-outline}"
    rounded: "{rounded.large}"
    padding: 0px 16px
    height: 40px
  button-preview:
    backgroundColor: "{colors.light.secondary}"
    textColor: "{colors.light.primary}"
    typography: "{typography.button-small}"
    rounded: "{rounded.small}"
    padding: 0px 10px
    height: 28px
  command-panel:
    backgroundColor: "{colors.light.panel}"
    textColor: "{colors.light.foreground}"
    typography: "{typography.command}"
    rounded: "{rounded.large}"
    padding: 14px 16px
  card-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.foreground}"
    typography: "{typography.card}"
    rounded: "{rounded.none}"
    padding: "{spacing.card}"
  button-primary-dark:
    backgroundColor: "{colors.dark.foreground}"
    textColor: "{colors.dark.background}"
    typography: "{typography.button}"
    rounded: "{rounded.large}"
    padding: 0px 20px
    height: 40px
  button-submit-dark:
    backgroundColor: "{colors.dark.primary}"
    textColor: "{colors.dark.on-primary}"
    typography: "{typography.button-outline}"
    rounded: "{rounded.none}"
    padding: 8px 16px
    height: 36px
  button-outline-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.foreground}"
    typography: "{typography.button-outline}"
    rounded: "{rounded.large}"
    padding: 0px 16px
    height: 40px
  button-preview-dark:
    backgroundColor: "{colors.dark.secondary}"
    textColor: "{colors.dark.primary}"
    typography: "{typography.button-small}"
    rounded: "{rounded.small}"
    padding: 0px 10px
    height: 28px
  tag-dark:
    backgroundColor: "{colors.dark.secondary}"
    textColor: "{colors.dark.muted-foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: 2px 6px
  command-panel-dark:
    backgroundColor: "{colors.dark.panel}"
    textColor: "{colors.dark.foreground}"
    typography: "{typography.command}"
    rounded: "{rounded.large}"
    padding: 14px 16px
---

# registry.directory

## Overview

registry.directory helps developers, and the agents they work with, find a
shadcn component when they don't know which registry has it.

This file covers the site, and what carries its name elsewhere: a cover for a
pull request, a button in a README, a social image, a short video.

Think of a printed index: warm paper, thin rules, small type, and every entry
set the same way so two of them can be compared at a glance. Each registry in
it has its own look, so the page around them has almost none. Nearly all the
colour on screen comes from the registries' avatars.

It is dense but calm. Many entries fit on a screen because the type is small
and the chrome is missing, not because the space between them was squeezed.

## Colors

There is no brand colour. The palette is ink on paper, and it swaps with the
theme.

- **Paper and ink:** light mode is a warm off-white (#FCFAF6) with near-black
  text (#0A0A0A). It is never pure white. Dark mode is neutral, with no warmth:
  #0A0A0A with #FAFAFA.
- **Three steps of text:** `foreground` for names and titles,
  `foreground-secondary` for descriptions inside a card, `muted-foreground` for
  everything that supports them.
- **`foreground-faint` is decoration:** the `$` before a command, the dot
  between two facts. It doesn't have the contrast to carry a word.
- **`primary`** fills the submit button of a form. The large buttons are filled
  with `foreground`: a step darker on light, the same on dark.
- **Lines:** `border-subtle` draws cards, tags and the rules between sections.
  `border` draws fields, buttons and panels.
- **`panel`** is the inside of a command panel, one hair away from the page.
- **Green means included or on:** the ticks beside what a registry offers, the
  Premium only switch, a copy that worked. It never marks a button, a link or
  a heading, and never says something alone: a word or a shape says it too. On
  light, `included-text` reaches 3.5:1, so keep it to a switch's own label and
  don't set new small text in it. On dark it reads at any size.
- **Red is for errors** and nothing else.

Both themes ship together and follow the visitor's system. Pressing `D` swaps
them.

## Typography

Two families, both free on Google Fonts, and each has a job. Without them, a
page uses the system's sans and mono. An image never does.

- **Schibsted Grotesk** says things: headings, descriptions, names, facts
  about an entry.
- **IBM Plex Mono** is for what you could type or navigate to: the wordmark and
  the line under it, the search field, commands, paths, back links, the footer.
  It also sets the counts at the top of a registry's page.

Headings are semibold and slightly tight (-0.02em), and they stay small. The
largest on the home is 30px, 24px on a phone. Hierarchy comes from weight and
ink before size.

Uppercase is for one or two words, as in a tag or the title of a panel, never
a sentence. Numbers that sit in a column use tabular figures.

## Layout

- The page is 1280px at most. Reading pages, such as About, are 672px.
- A section of the home is a rule across the page, then a 300px column with
  the heading and one sentence, then the cards. The heading stays in view while
  its cards scroll. On a phone it goes on top.
- In a section, the first card takes the whole row and the rest go two by two.
  A collection is an even grid: four columns on a computer, one on a phone.
- Cards sit 12px apart. Inside, 16px of padding, or 24px in the leading card.
- Images are 1200 by 630px, the size of our share cards, with a 64px margin.
  Where a place asks for 2:1, 1280 by 640px with the same margin.
- Everything on a card keeps its place from one card to the next, so a row can
  be read across.

## Elevation & Depth

The page is flat. A 1px border does what a shadow would do, and the card has
the same background as the page, so the line is all there is.

Shadows belong to what floats over the page: dialogs and tooltips. A dialog
also dims and blurs what is behind it. On the page itself, a registry in the
search results lifts when you point at it, and that is the one card that does.

## Shapes

What you browse is square: cards, tiles, lists, tags, the search field,
dialogs and tooltips.

Buttons, and the panels you copy a command from, are rounded: 8px (`small`)
when the button sits inside a card, 10px (`large`) for every other button and
for panels. A dialog's submit button is square, like the fields above it.

Avatars are circles. The beta tag beside the wordmark is the only pill. The
same shapes hold in an image.

## Motion & Micro-interaction

Motion answers a person or explains a thing. Hovering a card shifts its border
and underlines its title; the card doesn't move or grow.

Three things on the home move by themselves. The wordmark draws itself once,
and the search field shows example searches. The collection tiles have a small
drawing of the component they hold, and one part of it moves the way the real
one does: a card changes column on the kanban, a row is selected on the table.
Tiles take turns, stop while someone points at them, and have a Pause button.

A video follows the same manners. The background stays still, a card arrives
with `surface-enter`, and one thing moves at a time. Nothing zooms or bounces.

With `prefers-reduced-motion`, the tiles and the search examples stay still.

## Voice & Content Strategy

- **Tone:** plain, brief, factual. No exclamation marks and no superlatives.
  Say what a thing is, not how good it is.
- **Capitalization:** sentence case for headings and buttons. The site's name
  is always lowercase, dot included: registry.directory.
- **Words we keep:** a *registry* publishes *components*. What anyone can
  install is **Free**, what asks for an account or a license is **Premium**,
  and what we couldn't check is **Not confirmed**. Seeing a component running
  is a **Preview**.
- **Buttons** name what happens: "Preview", "View on GitHub", "Submit".
- **Affiliate links** always say "Affiliate" beside the link.
- **Numbers:** 7.9k, 2.0k items, updated 19d ago. Facts go on one line,
  separated by a middle dot.
- **Errors** say what went wrong and where to go next.

## Components

- **Registry card:** avatar and name first, then the description, then the
  facts. The whole card opens the registry.
- **Component card:** whose it is, then its name, what it does, and whether it
  is Free or Premium. **Preview** and **Affiliate** sit in a footer behind a
  rule, at the right.
- **Search field:** full width, square, mono. When empty, it shows example
  searches one at a time, and Tab accepts the one on screen.
- **Command panel:** a small uppercase title in mono and a copy button, a rule,
  and the command on two lines, broken where a person would break it.
- **Tag:** square, bordered, uppercase. It informs and can't be pressed.
- **Avatar:** the registry's own, from GitHub. Without one, a circle in
  `secondary` with the first letter of its name, regular, in
  `muted-foreground`.
- **Icons:** Lucide, usually 12 to 16px, in the colour of the text beside them.
- **Buttons:** `button-primary`, filled with ink, for the one main action.
  `button-outline`, with a 1px `border` line, for the next one. Inside a card,
  `button-preview`, small and grey. `button-submit` closes a form. On the site,
  the main one dims to 90% when pointed at and the outlined one fills with
  `accent`.

### Wordmark

`registry.directory` in IBM Plex Mono semibold, with "registry" in `foreground`
and ".directory" in `muted-foreground`. Use the files, not live text:

- `@wordmark.svg` on light, `@wordmark-dark.svg` on dark.
- `@mark.svg`, the favicon: `r.d` in white on a black square. Only on a light
  ground, where the wordmark would be placed narrower than 100px. An image
  that is later shown small keeps its wordmark.

Leave at least the height of its letters free on every side. Don't recolour it,
tilt it, put it in a box, or join it to another logo.

### Images

An image is a small piece of the page, about 500px wide, enlarged. The `image`
sizes are the site's own at around 2.4 times, so they stay readable when the
picture is shown small.

- **Ground:** `background`, flat to the edges. No gradient, texture, glow,
  photo or 3D.
- **Wordmark:** on the top margin, at the left, 320px wide.
- **Headline:** `image.headline`, at the left. It says what changes for a
  visitor or what they get, as in "Four new registries". No pull request
  numbers.
- **Under the headline,** one of two things. Cards, when the news is about
  registries or components with a name, and then the headline takes one line.
  Otherwise a sentence in `image.body` and `foreground-secondary`, and then the
  headline may take two.
- **Position:** the sentence or the cards end on the bottom margin. The headline
  sits halfway between them and the wordmark.
- **Cards:** the site's card, square, with a 2px `border-subtle` line drawn
  inside it and 40px of padding: avatar, then name in `image.name`. Two fill a
  row and four go two by two. With three, the first takes the whole row. One or
  two may add a line in `image.body`. Three or four show only names: counts and
  Free or Premium go in the text beside the image. For more than four, put the
  number in the headline and show four.
- **Captures:** a real one, cropped to the part that changed, with a 2px
  `border-subtle` line. For two, "Before" and "After" go above them in
  `image.label`, uppercase.
- **Smallest text:** 34px, except `image.label` and the letter of an avatar
  without a picture, which are 24px.
- **Edge:** no border or shadow around the image, even where its paper meets a
  white page.
- **Light and dark:** make both where the place can choose, as GitHub does.
  Where only one fits, use dark, like our share cards.
- **Export:** a PNG, or an SVG with its text turned into outlines.
- **Alternative text:** the headline, then the names or the sentence.

### Buttons outside the site

GitHub removes styles from Markdown, so a button there is an image inside a
link. Draw `button-primary` or `button-outline` at its own size, with the label
centred, no icon, and as wide as its text and padding ask. Export an SVG with
the text turned into outlines, or a PNG at twice the size: a font won't load
there. Make one for each theme, and put the action in the alternative text.

```html
<a href="LINK">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="merge-dark.svg">
    <img src="merge-light.svg" alt="Merge" height="40">
  </picture>
</a>
```

An image in two themes goes in the same `picture`, without the link.

The page around it is white or nearly black, not our paper, so an outlined
button is filled with `background`. Use one main button per message, and
`button-preview` inside a table. The label is the verb, with the thing when it
isn't obvious: "Merge", "Open", "View preview".

## Do's and Don'ts

- Do use a border before you reach for a shadow or a tinted background.
- Do check every screen in light and in dark.
- Do say Free or Premium on every component that is compared with others.
- Do keep avatars and author names as their owners made them.
- Don't add an accent colour. If something needs attention, use ink or weight.
- Don't round a card, a tag or the search field.
- Don't set a paragraph in mono, or a sentence in uppercase.
- Don't use pure white as a page background.
- Don't use `foreground-faint` for text that has to be read.
- Don't add anything else that moves by itself.
- Don't decorate an image to fill it. Empty paper is part of the look.
