---
name: review-submissions
description: Audit pending registry submissions for registry.directory, produce an admission verdict for the maintainer, and take the approved batch to production, from the pull request and the indexer to the final check on the live site. Use this whenever asked to review submissions, check the submission inbox, audit a new registry, review a PR that touches directory.json, ship or verify a batch, or when the maintainer asks what arrived ("what's new?", "anything pending?"). Always follow this procedure instead of improvising a review.
---

# Review Registry Submissions

registry.directory lists shadcn/ui component registries. Anyone can submit one (see `apps/web/public/how-to-submit.md`). A round is done **with the maintainer (@rbadillap) present**, in the chat where he asked for it, on a phone or a computer. You do the work; he decides twice, and those two answers are all it should cost him.

| Step | Who |
|---|---|
| 1. Gather the inbox · 2. Probe · 3. Report the list | You |
| **Which ones go in** | He picks |
| 4. Prepare the batch, run the indexer, bring him its pull request | You |
| **Merge, publish and clear them from the inbox** | He says yes |
| 5. Merge, promote, check the live site, clean the inbox | You, on that yes |

A yes counts for the round it was given in and for what you described when you asked. Never merge, promote, delete or write to an author without it. When a step needs an account or a computer you don't have, finish everything else first, then say in one line which step it is.

He reads this between other things: one message per decision, a line per registry, and no pull request numbers he has to remember.

## The admission criterion

The directory audits **honest resolution, not business models**. A registry is admissible when the URLs it publishes resolve to what they promise:

- **Admissible**: items return real, installable source code in `files[].content` — OR items are gated (account or license) and the gating is declared in the index rather than hidden. The declaration is `meta.access` on each item (`"account"` or `"license"`, see `apps/web/public/how-to-submit.md`). A registry where every item is gated is admissible on the same terms.
- **Not admissible**: index or items that 404, return HTML instead of JSON, contain empty/placeholder file content, or silently gate content while presenting as open.
- **Popularity is irrelevant.** Zero stars, brand-new projects, and third-party submissions (submitter ≠ registry owner) are all acceptable. Only resolution matters.

When a case does not clearly fit (partially gated without declaration, index resolves but many items broken, claims that contradict reality), do not force a verdict — mark it NEEDS_HUMAN with the evidence.

## Step 1 — Gather the inbox

Check every source; each may have items the others don't:

```bash
# API submissions (Vercel Blob), run from apps/web:
pnpm exec varlock run -- node scripts/list-pending-submissions.mjs

# Manual submissions (GitHub PRs that touch directory.json):
gh pr list --state open --json number,title,author,createdAt,files \
  --jq '.[] | select(.files[].path == "apps/web/public/directory.json")'

# Issues: mostly updates to listed registries, which the API answers with 409:
gh issue list --state open --json number,title,author,createdAt
```

Where `gh pr` and `gh issue` are refused, `gh api` reads the same:
`repos/rbadillap/registry.directory/pulls?state=open` and `…/issues?state=open`.

The inbox needs access to the private store. Without it, ask for the entries
**whole**: a list of names and addresses leaves out `description`, `namespace`,
`featured` and `pro`, which are the author's words and part of the audit.

If all are empty, report "no pending submissions" and stop. If you can't read
one, say which one at the top of the report: a partial inbox must never read
as a complete one.

Before probing, sort what arrived:

- **Already listed.** Look for the site, the index address and the repository in
  `directory.json`, not only the name.
- **Sent twice.** The inbox files each index address apart, so an author who
  corrects the address appears twice. Keep the one whose items carry `type` and
  `files`, usually the later one, and remember to clean both.
- **Left from an earlier round.** An entry older than the last round was either
  passed over or never seen. Say so instead of presenting it as new. The last
  round is the last change to the list on `main`:
  `git log -1 --format=%cs origin/main -- apps/web/public/directory.json`.

**An update to a listed registry** gets the same probe, on the fields that
change. A new `namespace` also changes the registry's key; see
[When the key changes](#when-the-key-changes).

## Step 2 — Run the probe on each submission

Never skip steps, and never conclude from the index alone — an index can be healthy while every item is broken.

Probe again before preparing the batch if hours have passed: indexes move.

1. **Index**: fetch `registry_url`. It must return valid JSON with a non-empty `items` array. Record the item count and the mix of types. A page reader can cut a long index: take the full count from the copy in the author's repository or from the author's site, and say which. If the site's `robots.txt` closes the index to programs, or it can't be reached, don't go around it, not even through a copy: report it as NOT AUDITED. If it leaves another address of the index open you can read that one, saying which, but the submission stays NOT AUDITED.
2. **Items**: pick 3–5 items spread across different types (ui, block, lib, etc. — not 5 of the same kind). If the author also sells something, read the prices first and probe items from both sides, free and paid. Fetch each item's individual JSON from the same base URL pattern. A registry that only installs from GitHub (`owner/repo/item`) may publish no item files at all; without them its page here can't show or install anything, so it's missing something. For each, verify `files[].content` holds real source code: non-trivial length and plausible content for its declared path (a `.tsx` file should read as TypeScript/React). Record per-item file counts and content sizes — they are your evidence. An item that answers 401, 402 or 403 passes when its `meta.access` says `"account"` or `"license"`. Gated with no `meta.access`, or with the gating declared some other way (a field of its own, the description), is NEEDS_HUMAN: say how it is declared, if at all. A 200 whose files are missing or empty is not gating, it is a FAIL, except for a theme or style: its content can be `cssVars` or `css`, so it passes when those aren't empty. A file that only re-exports a compiled package is not source: NEEDS_HUMAN, and if every item you probed does it, recommend rejecting. A `429` says nothing about the item: wait and ask again.
3. **Declared fields vs reality**: the submitted `name`/`description` must reasonably match what the registry actually serves, and `url` must be a live homepage. Mismatches are a signal of carelessness or misrepresentation — note them. Look also at what the registry is for: one whose items only open the door to a paid service, or that handles other people's personal data, is NEEDS_HUMAN even when it installs.
4. **Source repo**: if `github_url` was provided, confirm the repo exists and is public (`gh repo view owner/repo`, or its page on the web). Note whether the submitter appears to be the owner (informative, not required). Find the licence, there or on the site: when it isn't an open source one, read what it says about redistributing the code and put it in the registry's line.
5. **Optional v2 claims** — audit each one that was submitted; skip silently the ones that weren't. If you were never shown whether they were sent, write "not seen", which isn't the same as "not submitted", and say that the PASS still depends on them:
   - `namespace`: fetch `https://ui.shadcn.com/r/registries.json` (the official shadcn registry index; the same list is `apps/v4/registry/directory.json` in `shadcn-ui/ui`, easier to read whole) and confirm the handle exists there AND its homepage domain matches the submitted `url`. A namespace that isn't in the official index, or that belongs to a different site, is a false claim. When the author sent none but the index lists one for the same site, use it. Items that depend on a handle the index doesn't list still pass: the page here shows the extra step.
   - `featured`: every name must exist as an exact item `name` in the fetched `registry.json` (case-sensitive). Record which resolve and which don't. One or two unresolved names is sloppiness (note it); mostly-unresolved is misrepresentation.
   - `pro`: each boolean is a claim about what the vendor sells — check the live site (pricing page, homepage). `true` claims need visible evidence (a pro tier, templates for sale, a Figma kit, MCP/agent tooling, a team license tier). A `false` that's visibly true on the site is fine (under-claiming is allowed); a `true` without evidence is not.
   - Any false v2 claim → NEEDS_HUMAN with the evidence. These fields render on the registry's public landing page, so a false claim ships a lie under our name.

## Origin determines scrutiny, not leniency

- **API submissions** (`origin: "api"` in the Blob entry): nobody tested anything by hand before it reached you — the API validates only field format. Your probe is the first and only audit. Apply every step fully.
- **PR submissions**: even when the PR author says they tested an install, run the full probe anyway. Verify, don't trust.

## Step 3 — Report the verdict

Keep this for each submission, as your evidence:

```
### <name> — PASS | FAIL | NEEDS_HUMAN | NOT AUDITED
- Source: api submission <id> | PR #<n>
- Index: <item count> items at <registry_url> (<types summary>)
- Items probed: <name> (<n> files, <total chars>), <name> (…), …
- Fields vs reality: <ok | discrepancies>
- Repo: <exists/public/owner-match | not provided> · Licence: <name, and any limit on redistributing>
- V2 claims: <not submitted | not seen | namespace ok/false, featured n/m resolved, pro ok/unsupported claims>
- Notes: <anything the maintainer should weigh — edge cases, oddities, standout quality>
```

What the maintainer gets is shorter, and he should be able to decide from it on one screen. One list for the whole round, however the work was split, with a line of 20 words at most for each registry:

- **Can go in** (PASS): what it brings, and whether it's Free or Premium.
- **Missing something** (NEEDS_HUMAN the author can fix): what, and whose move it is.
- **I'd reject** (FAIL, or NEEDS_HUMAN that is so on purpose): the reason, and whether it can be sent again once fixed.
- **Couldn't audit** (NOT AUDITED): what stopped you, and who can open it.

Then whether the ones that can go in fit (next), and one question: which ones go in.

**Whether they fit.** The search file has a limit, `ITEMS_FILE_LIMIT_BYTES` in `apps/web/lib/items-file.ts`, and the build stops there. Compare it with what is published, and count about 250 bytes for each new item:

```bash
curl -s https://registry.directory/items.json | wc -c
```

Where that address is out of reach, build the site from `main` and take the size
of `apps/web/.next/server/app/items.json.body`.

If the batch doesn't fit, making room is a pull request of its own, merged before the batch's.

## Boundaries

These exist because public actions represent the maintainer personally:

- Never merge a PR, promote a deployment, prepare an entry in `directory.json` or delete a submission on the strength of the audit. Each follows the maintainer's yes in this round.
- Commits carry the maintainer's name and credit no tool. The same goes for the text of pull requests and issues.
- Never post PR comments, issues, or any public reply. If a welcome or rejection message is wanted, draft it, show it, and publish only after explicit approval of the exact text. The one exception is the evidence issue of step 5, which answers no one, when he wants one.

## Step 4 — Prepare the approved batch

Start only from the maintainer's decision, not from the verdict. A rejected
submission has nothing to prepare: ask for his yes to delete it from the inbox,
naming it. Any communication to the author is the maintainer's, per the
boundaries above.

1. Branch from an up-to-date `main`. One batch is one branch and one pull
   request, with the new registries and the updates together.
2. Add or edit the entries in `apps/web/public/directory.json`. Match the
   existing format and the schema in
   `apps/web/public/schemas/directory.json`. When a count in a description
   disagrees with the registry's site, use the site's. New entries go at the
   end, oldest submission first: the home's "Recently added" shows the last five.
   Write each description as what someone gets, in one or two sentences, and say
   what is free when the author also sells something. `featured` and `pro` are
   the author's to claim, so leave them out when you haven't seen them.
3. Push the entries, then index every key the batch touches (next section).
   Don't open a pull request yet: the workflow opens it, with the entries and
   their data together. Open it yourself only when you index on a computer, and
   then say what changes for a visitor first, what needs a person's judgment
   next, and the steps around the merge last.
4. Check the pull request the run opened before bringing it: the counts against
   your audit, Free and Premium, and that nothing else changed. Then give him the
   link, what goes in, how much room is left in the search file, and one
   question: merge it, publish it and clear those entries from the inbox?

### Indexing an approved entry

`directory.json` only declares that a registry exists. Its catalog lives in
`apps/web/data/registries/{key}.json`, which only the indexer writes: nothing
fetches a registry at build or request time.

An entry with no view fails the prebuild guard, which is the correct behavior:
it catches `directory.json` and `data/` drifting apart. So an approved entry is
not finished until it has been indexed, **before the merge**.

**The keys.** A key is the filename stem the indexer derives from the entry: the
namespace without its `@`, else the GitHub owner lowercased, else a slug of the
name. `apps/web/data/manifest.json` shows it afterwards.

**From GitHub, with no laptop and no secret.** The "Index registries" workflow
only starts by hand, by someone with write access, and it runs the scripts of
the branch it is given. Review the batch's branch first, then start it there
with the keys left blank: it takes every registry the branch adds.

```bash
gh workflow run index.yml --ref <batch-branch>
```

The same form is in **Actions › Index registries › Run workflow**, where "Use
workflow from" is the batch's branch. Write keys only for a registry the branch
updates instead of adding, and then write those of the new ones too. Add
`-f retry=true`, or tick the box, when a registry asked to slow down.

1. The run opens **one pull request to `main`**, with the entries and their
   data. That is the batch's pull request: don't open another.
2. New data goes in a branch of its own, `index/…`, on top of the batch's. When
   the batch's branch already holds the same data, the pull request comes
   straight from it.
3. Its checks wait until someone with write access presses **Approve workflows
   to run** in it.
4. If the run stops because `main` has newer data or conflicts, merge `main`
   into the batch's branch and run it again.
5. If the run ends with an error that links to a branch, everything is safe in
   it: open the pull request from that link. It happens when the repository
   doesn't allow GitHub Actions to create pull requests.

A second run with new data opens a newer pull request that points at the
earlier one. Close the earlier one.

To refresh registries that are already listed, start it on `main` with their
keys: `-f registries=<key>,<key>`.

**On a computer with the repository**, on the batch's branch:

```bash
# from apps/web
node scripts/index.mjs --only=<key>,<key>
pnpm views:check
```

Commit everything that run changed under `apps/web/data/` alongside the
`directory.json` change: together they are one fact.

If the origin is unreachable during indexing, do not force it: the run reports
the status and, for a `429`/`5xx`, prints the retry command. A `401/402/403/404`
on the index at this point contradicts the audit that approved it — report that to the
maintainer instead of committing a `missing` entry.

See `apps/web/scripts/README.md` for the indexer's full behavior.

### When the key changes

Adding a `namespace` to a listed registry changes its key, and a partial run
doesn't clean up after the old one. Before indexing, move what is on disk to
the new key, leaving the data as it is:

- rename `data/registries/{old}.json` to `{new}.json` and set its `key`;
- change that record's `key` in `data/manifest.json`;
- rename its entry in `data/demos.json`, if it has one.

Keep both files sorted by key. A registry with a `github_url` keeps its page's
address; one without moves to its new handle, so tell the maintainer.

## Between the pull request and production

His yes to that question covers these, in this order. If any of them finds
something he hasn't heard, stop and tell him first.

1. **Merge.** Checks must be green, so the indexer has already run. The merge
   updates the `dev` environment and builds a production deployment that stays
   waiting. It publishes nothing.
2. **Promote.** Production changes only when that deployment is promoted. Promote
   the one built from the head of `main`, and note which one was serving before:
   it's the way back.
3. **Verify** (step 5).
4. **Clean up the inbox**, after the live check and not before: an entry is the
   only copy of what its author sent. Delete each submission of the batch, by its
   exact address, both when it was sent twice:

   ```bash
   # from apps/web
   pnpm exec varlock run -- node scripts/delete-pending-submission.mjs <registry_url | id>
   ```

Close the round with one message: what went live, what stays in the inbox and
why.

## Step 5 — Verify production

A green build says the code compiles, not that visitors see the change. After
the promote, look at the site itself:

1. **The right commit.** The deployment serving `registry.directory` was built
   from the head of `main`. If it wasn't, stop and say so.
2. **Each registry in the batch.** Its page opens, shows its item count and
   description, and its featured items are the ones in the entry.
3. **Search.** Look for one item from each new registry and open it. An open
   item shows its code; a closed one sends people to its registry's site.
4. **Updates.** The old text is gone, and a new namespace appears in the
   install command.
5. **Errors.** The new deployment has no new runtime errors.

Take a screenshot of each thing you checked, on the live site, never on a
preview or a local copy.

Show him the screenshots in the chat, with anything that failed.

### The evidence issue

When he asks for a public record, open one issue for the round, titled `Production check: <what shipped>`, with:

- the commit and the date;
- a table: what was checked, the result, and its screenshot;
- what failed, or couldn't be checked, stated plainly.

Screenshots go to the `pr-captures` branch, never to `main`. Link them by
commit SHA so they can't change later, and look at each image before you
publish it.

The issue is public. Leave out email addresses, anything from the private
inbox that isn't in `directory.json`, credentials and the names of private
settings, and anything a visitor wrote.

## References for the probe

- [registry.json schema](https://ui.shadcn.com/docs/registry/registry-json) — what a valid index looks like
- [registry-item.json schema](https://ui.shadcn.com/docs/registry/registry-item-json) — what a valid item looks like; `files[].content` is where real code lives
- [shadcn CLI](https://ui.shadcn.com/docs/cli) — `npx shadcn@latest add <item-url>` is the consumer behavior the probe simulates
- `apps/web/public/how-to-submit.md` — the contract submitters were given; what they were promised is what you audit against
