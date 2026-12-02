# Profile view — widget 2, in the same shell

The header's right-hand group ends with the profile: a box reading who the record is about, straight
out of the document — `male · 1961 (65)`. It is a button, and it opens the profile view in the
centre column of this page. No second page, no file of its own: the view draws the record the app
already holds.

The wireframe is `docs/wireframe-health-v11d-profile.svg` (SCRUM-52); the widget numbers are the
registry's (`docs/WIDGETS.md`).

## What it is

| Piece | Where |
|---|---|
| the header button (widget 2) | `body/index.html`, `<div class="bar">`, `#profileBtn`; the text is written by `paintProfileButton()` from `meta.profile` |
| the view | `body/index.html`, `#profileBody` inside `#main` — the centre column, so the ruler, the left list and the right panel stay where they are |
| open / close / repaint | `setProfileView()`, `buildProfile()`, `profileOf()`, and the `profile` field on `state` |
| the cohort, the inputs and the blind spots, as rows | `body/lib/profile-view.js` — `ProfileView.build()`; pure, no DOM and no clock, the same shape as `body/lib/right-panel.js` |
| the identity rows, and the words "not recorded" | `profileOf()` and `pvIdentity()` in `body/index.html` — the file's own `meta.profile`, as text |
| the one reading of the birth year | `workingYear()` — the document's, and there is no other (SCRUM-77 removed the knob that could move it) |
| what the acceptance run reads | `window.__profile()` (identity rows and the control count), `window.__openProfile()`, `window.__closeProfile()`, `window.__profileBlocks()` |
| the rules, pinned without a browser | `scripts/graph-view.test.ts` (SCRUM-49) and `scripts/profile-view.test.ts` (SCRUM-16, SCRUM-77) |

## The contract

- **The identity is the document's.** Name, sex, year of birth and region are read from
  `meta.profile` (`docs/DATA-CONTRACT.md` §Envelope) and written nowhere else. A document with no
  profile says `no profile` in the header and `unnamed profile` in the view; the page never invents
  one.
- **The age is the year's age.** The contract carries a year, not a birthday, so the view prints
  `65 y today` and says nothing about months.
- **Nothing is written, and nothing invites a value (SCRUM-77).** There is no input, select, textarea
  or contenteditable in the view: a value typed there would be a second copy of the truth that can
  only disagree with the file. A field the document does not carry reads **"not recorded"** — a
  visible placeholder, not an empty box. Only the skill or agent that owns `kg.json` writes it.
  `docs/components/profile.md` is the behaviour and the scenarios a reviewer runs.
- **Back returns to the same selected date.** Opening and closing changes neither `state.date` nor
  `state.event`; closing rebuilds the centre column from the date, exactly as the graph view does.
  Picking a date anywhere (ruler, player, a row, a linked item) leaves the profile view.
- **One view at a time.** Opening the graph closes the profile view, and ✕ on the centre closes it
  the same way; the two views never argue over the centre column.
- **No number without a source.** Every table in `body/lib/profile-view.js` is held to the file that
  produces it by `scripts/profile-view.test.ts`: SCORE2's ages, regions and six inputs to
  `src/score2.ts`; Lee's seventeen rows, their whole-number points, the age floor, the four bands and
  the discrimination to `src/lee.ts`; the cohort and its sizes to `docs/LEE.md`; the region's cost to
  `docs/SCORE2.md`; the baseline table the forecast starts from to `LE_BY_SEX` in `body/index.html`.

## What this view draws today

| # | Widget | Drawn | Where it comes from |
|---|---|---|---|
| 26 | Subject — name or `unnamed profile`, sex, birth year, age today, and the record's age span | yes | `meta.profile` and the record's own dates |
| 27 | Cohort — SCORE2 (10-year CVD, ages 40–69, four ESC regions, and the region refusal), Lee (HRS 1998 cohort, 11,701 developed / 8,009 validated, four printed bands, c = 0.84 / 0.82) | yes | `src/score2.ts`, `src/lee.ts`, `docs/LEE.md`, `docs/SCORE2.md` |
| 28 | Inputs — every fact each model reads, its state on this record (`●` supplied, `—` nobody asked, `✗` refused), the record and date behind it, Lee's points so far, and the refusals (diabetes and no region on SCORE2; nine missing Lee items) | yes | the document's own nodes, plus the two models' fact lists |
| 29 | What no model reads — family history, sleep, vaccinations, depression, loneliness | yes, as named facts | by absence from both fact lists; Lee's `LIMITS` says social and psychological measures carry no weight |
| 30 | What you may change — **removed by SCRUM-77** | gone: the view of a document does not edit it | the identity is text and a missing fact says "not recorded"; see `docs/components/profile.md` |
| 31 | Who may see this record — one file on one device, no accounts, no share link | yes | — |

### Why the knobs are gone

The wireframe gives each knob a years delta (female, per five years of birth year, smoking, steps).
**No file in this repo derives any of them** — but that was never the real problem. The profile carried
a live input for the birth year, a sex switch and a smoking switch, and each of them was a second copy
of a fact the document already states: typing a year redrew the page with a different age and vanished
on reload, so the view could say something the file does not. SCRUM-77 removed them all.

What the view says instead: the document's own identity as text (`docs/components/profile.md`), the
age derived from the year on every draw, and the refusals in words where a measure has no published
effect size. The one sentence the step row carried survives under "what no model reads": no model in
this repo reads a step count, and no effect size with a published source exists. The baseline table
the forecast starts from is still read from `meta.life_expectancy` (`LE_BY_SEX`), never assumed.

The birth-year knob was T05's acceptance on this page: the graph page's `src/ProfileChip.tsx` has had
it since T05, and the case page did not. SCRUM-77 retired that acceptance with the knob — the graph
page corrects a year the reader types, and this page may not, because the year belongs to the file.
`bun run test` and `scripts/profile-view.test.ts` hold the page to the new rule: no control in the
view, one reading of the year, and `state.born` / `state.smoker` / `setBorn` gone from the source.

The owner's amendment of 2026-11-24 allows one thing more: a **computed** summary of the record's
prognosis nodes — a headline number per enabled prognosis with its certainty — because the profile is
not an official document, it is what this app can say about the person. It is not drawn yet; the
governing spec is `docs/components/prognosis.md` (SCRUM-81), and `kg_demo.json` carries no prognosis
node. When it is drawn it stays read-only: disabling a prognosis in the right panel changes the
summary and writes nothing.

## Honest limits

- The two estimates are **not run** in this view. The page cannot evaluate `src/score2.ts` or
  `src/lee.ts` — they are TypeScript modules of the viewer, not part of the single-file page — so the
  view lists what each model reads, and says what stops it, rather than printing a risk or an index.
  For this record SCORE2 refuses on three counts (no region in the file, diabetes in the record, no
  smoking record) and Lee supplies 3 of its 12 items.
- A fact the record does not carry is `—`, never a zero: a missing item is not an absence, which is
  the rule `src/lee.ts` refuses by.
- Nothing here is a prognosis. A Lee band is a group's observed 4-year mortality; SCORE2's number,
  when it can be computed at all, carries its own `limits` sentence wherever it is shown.
