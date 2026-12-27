---
name: home-captures
description: Choose, take and refresh the three pictures in the home's Dashboards box. Use this whenever asked to change which registries appear there, to refresh a picture that looks old, or when one of those registries closes, moves or loses its preview. It proposes and stops; the maintainer picks.
---

# Home captures

The first collection on the home shows three real components instead of a
drawing. They speak for the whole site, so **a person picks them**. Your job is
to bring evidence and good pictures. Never add, swap or reorder one on your own,
not even when one breaks.

The list is `HOME_CAPTURES` in `apps/web/lib/home-captures.ts`. Nothing else
decides what appears: not the indexer, not the stars.

The rule for choosing: **a registry that can be relied on to stay**, with a
dashboard that reads well in a small picture.

Everything here runs from a cloud session: the repository, web search and a
browser. Nothing needs the maintainer's computer.

## 1. Gather the signals

Candidates are the registries of the Dashboards collection that have a Preview.
The item can be another dashboard of the same registry, not the one on its card.
Write down what you find, with its source, and "not known" where you can't tell.

| Signal | Where to look |
|---|---|
| How long it has existed | The repository's creation date; when it first appears in our history: `git log --reverse -S '<its domain>' --format=%ad --date=short` |
| Whether it is alive | The last push, and whether the repository is archived or gone |
| Whether its index answers | Its status in `apps/web/data/manifest.json` across that file's history. `ok` says our copy was good; it isn't proof that the site was up every day |
| Who stands behind it | An organization or a person, how many people contribute, and whether something is sold that pays for the upkeep |
| Whether others depend on it | Forks and stars. They measure reach, not permanence: never enough alone |
| Whether the picture works | Open the preview at 1440 pixels wide. The dashboard shows whole, without menus, banners or empty boxes, in light and in dark |
| Whether we may show it | The author's license and any page about embedding or images |

Nobody can know that a registry won't close. Say what each signal can't tell.

Say it when a candidate is a commercial partner of the directory (it is listed
in `apps/web/public/affiliates.json`): the maintainer should pick it knowing so.

## 2. Propose, and stop

Bring at most five candidates, one line each: the strongest reason for it and
the strongest one against. Say which three you would pick and why. Then stop
until the maintainer answers.

Keep this in the conversation. The repository is public, so don't write in it,
in a commit or in a pull request why a registry was left out.

## 3. Take the pictures

First look for a picture the author already publishes for others to use. If
their page asks to link it and not to copy it, link it: put its address in
`light` and `dark`. It stays current without us. Open both addresses first.
Leave `dark` out when they publish only one. Don't invert or repaint it.

When there is none, take it:

1. Open the component on a page of its own, without the site's menus. Most
   authors link one: "Open in new tab", "Full screen", "View full page".
2. Set the window to 1440 by 960. Wait until the charts have finished drawing.
3. Take it in light and in dark, using the author's own theme switch.
4. Crop to 3:2 from the top. Crop only: never repaint, erase or retouch.
5. Save 720 by 480 WebP, quality 80, under 40 KB, as
   `apps/web/public/captures/<registry>-<item>-<light|dark>.webp`.
6. Fill in `takenFrom` with the page and `takenOn` with the day.

Look at both at 280 pixels wide, which is about their size on the home. If you
can't tell that it is a dashboard, it isn't a good one.

Then run the tests from `apps/web`, and open one pull request with the home
before and after, in light, in dark and on a phone.

## 4. When something changes

| What happened | What to do |
|---|---|
| The component looks different now | Take the picture again and update `takenOn` |
| Its page moved | Take it from the new page and update `takenFrom` |
| The preview broke, or the registry closed | Take its entry out of the list. The box goes back to its drawing by itself until there are three again. Then go to step 1 and propose a replacement |
| It became Premium | Nothing: the label comes from the index. Tell the maintainer, who may prefer another |
| The author asks not to appear | Take it out first, and then propose a replacement |

The box shows three pictures or none. If a file is missing, an item
leaves its registry or a linked picture doesn't load, visitors see the drawing.
So a broken picture is never urgent, and never a reason to choose for the
maintainer.

To check them, open the home and each `takenFrom` page and compare. Do it when
asked, and whenever you change the list.
