# The profile — who the document says this is

Fixed by `docs/wireframe-health-v11d-profile.svg`; the widget numbers are the registry's
(`docs/WIDGETS.md`). SCRUM-77 made the view read-only.

## What it is

The header's profile button opens this view in the centre column of the same page — same ruler, same
left list, same right panel, only the middle column changes. It is the app's answer to *who is this
record about*: the identity the contract keeps in `meta.profile` (name, sex, year of birth, region),
the age that year makes today, and the span the record covers, followed by what the two published
models can and cannot say about this record — the cohort they are measured against (27), the facts
each of them reads (28), and the facts neither reads (29).

## What it is not

It is **not the clinical card**. The Medical Card is the document a doctor reads: the findings only,
in the pack's section order, with no forecast anywhere in it (`docs/components/card.md`, SCRUM-78).
The profile is not an official document at all — it is what this app can say about the person, which
is why the owner's amendment of 2026-11-24 lets it carry a *computed* prognosis summary while the
card may not.

| | the profile | the clinical card (`docs/components/card.md`) |
|---|---|---|
| for | the person whose record it is | a clinician |
| holds | identity, the models' inputs and their refusals, what no model reads | allergies, medications, problems, immunizations, results, vitals, devices, social history |
| prognosis | a computed summary is allowed (owner's amendment) | never — no number, no curve, no strategy name |
| writes | nothing | nothing |

## What it must do

1. **Read only.** The profile carries no `input`, `select`, `textarea` or `contenteditable`, and no
   toggle that changes what the document means. The identity is text. A show/hide control (collapsing
   a column, the player's four buttons) is not a knob and stays. Only the skill or agent that owns
   `kg.json` writes that file; a view of the document never edits it.
2. **The document's own facts, in the document's own units.** Sex as the file spells it, year of birth
   as a year (the contract carries no birthday), region as recorded, the name as given. Nothing on the
   view is rounded, converted or re-derived into a unit the file does not use.
3. **A missing fact says so.** A field `meta.profile` does not carry renders the words **"not
   recorded"** — a visible placeholder, never an empty box inviting a value and never a plausible
   default. The row stays on the page: the absence is the finding.
4. **Age is derived, never stored.** `age = today's year − year_of_birth`, printed as `65 y today`
   and `64 y` beside a record dated in 2025. The page has one reading of the year — the document's —
   because there is no control that could move it.
5. **No number without a source.** Every table the view draws (the cohort, the inputs, the blind
   spots) is computed from the loaded document and held to the file that produces it by
   `scripts/profile-view.test.ts`. A row that cannot be derived says why, in words.
6. **Nothing is written.** No storage, no network, no file, and opening or closing the view moves
   neither the selected date nor the record.
7. **Prognoses, when they exist, are a summary.** Per the owner's amendment, the profile may render
   one headline number per enabled prognosis with its certainty, computed on each draw; disabling a
   prognosis in the right panel changes the summary and still writes nothing. The governing text is
   `docs/components/prognosis.md` (SCRUM-81, PR #65). It is **not drawn yet**: that spec is not on
   `main` and `kg_demo.json` carries no prognosis node.

## Scenarios

Run these in the built page — `dist/demo.html`, opened from `file://` — with the demo document, then
with a document the skill produced. The browser's console is the measuring instrument.

| # | do | expect |
|---|---|---|
| 1 | open the page at 1280 px, click the header's profile button, then run `document.querySelectorAll('#profileBody input, #profileBody select, #profileBody textarea, #profileBody [contenteditable]').length` | `0`. The profile has no control a value could be typed into, and nothing on it looks like one |
| 2 | read the identity rows under "who the document says this is" | `sex` reads `male`, `year of birth` reads `1961` as text, `region` reads `not recorded` (no region in `kg.json`); the line under the name reads `age 65 y today`, and the view says the age is derived and stored nowhere |
| 3 | type into the page (any field the reader can reach) and reload | nothing on the profile changed: every value is the document's, and the page's storage is empty |
| 4 | load a document whose `meta.profile` carries `year_of_birth` but no `sex` | the `sex` row reads `not recorded` — a visible placeholder, not an empty box and not a guess; the `year of birth` row and the derived age still render |
| 5 | load a document with `"region": "high"` inside `meta.profile` | the `region` row reads `high` — the same row, with the file's own word, because the app never picks a region for the person |
| 6 | with the profile open, click a date on the ruler, then press ← back | the view closes onto that date and nothing about the record is written; the profile reads the same facts when reopened |

## What is still missing

- **Region is not in the contract.** No `region` in `kg.json` (`docs/SCORE2.md` §The region), so the
  row reads `not recorded` for every document the schema accepts today; it renders a region the
  document does carry (SCRUM-78 reads the same field to pick a card pack).
- **The prognosis summary is not drawn.** The owner's amendment allows it, `docs/components/prognosis.md`
  is its spec, and that spec is still on an open PR; the demo document carries no prognosis node.
- **The 3D body follows the document's sex**, and falls back to the male atlas when the document names
  neither body — that is the viewer's default body, not a claim about the person. There is no control
  to switch it any more (SCRUM-77 removed it), so a reader who wants the other body must load a
  document that says so.
