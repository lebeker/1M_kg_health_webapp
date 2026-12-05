# 21 · what moves it — the predictions as a list, and the page behind each one

Drawn in `docs/wireframes/w4-what-moves-it.svg` (the list) and `w5-centre-prediction.svg` (the page).
Implemented in `body/index.html` (`predictionList`, `renderPrediction`).

## Entities: three kinds, never interchangeable

| kind | what it is | where it appears |
|---|---|---|
| **prediction** (`prognosis`) | a claim about the future: a curve, a declared form, parameters, sources | a row in 21 |
| **diagnosis** (`condition`) | a state a clinician asserted — *including* one derived automatically from analyses, which is still a diagnosis and is written as a doctor would write it | a sub-item, or a page of its own |
| **analysis** (`observation`) | a measurement with a date and a unit | never a row here |

`prediction ≠ diagnosis ≠ analysis`. The bug that started this list — "Type 2 diabetes, 0.0 yr" —
was entities mixed: a diagnosis rendered by the prediction template, which then filled the empty
slots with defaults ("anchor: birth", empty form, "reads the baseline alone") and priced it at zero.
A page renders the kind it was opened for; a node whose kind is not `prognosis` must never render
the prediction page.

## The row

```
▸  ◉  Type 2 diabetes                     −1.6 yr  open →
      ×1.25 · 2021 · 1 document
```

| part | what it is |
|---|---|
| `▸ ▾` | the app's own chevron in the 18×20 box. It **states** whether the sub-items are open. |
| row | the click target: expands or folds the sub-items. A chevron alone is 18 px of a 400 px row, and that hit area is the mistake the record list already made once. |
| knob | **six states: two colours × three shapes.** Colour: green = the diagnosis it rests on is confirmed; **yellow = it is not**. Shape: filled disc = on · hollow ring = off · **paled = not started yet** — and the **border pales with the fill**, never full strength on something that has not begun. Off *and* not started is a hollow ring in the paled colour, because a thing that is both must read as both. One class per state (`k-on`, `k-off`, `k-fut`, `k-off-fut`, each suffixed `-y` when unconfirmed) — composing two classes let `.future` beat `.off` and drew a switched-off prediction as a filled paled disc. |
| name | the prediction's label, on its own line, never truncated — the meta line sits under it. |
| meta | `×1.25` (form and ratio) and `1 document` (the documents it is asserted in), muted. **Not the date**: the date is a property of the node and the sub-item under it already carries it. |
| `−1.6 yr` | **the signed effect**, and the same number in the list and on the page: `LE(with) − LE(without)`, measured from one engine call that prices every strategy identically. It does not change when the knob is clicked — a claim costs the same whether or not you have switched it off, and the switch moves the *total*, not the row. A ratio on the hazard can only take years, so a risk always reads `−`; a mixture that costs life reads `−` too. `0.0` is a measurement, not a missing value. |
| `open →` | the link to the prediction's own page. Same idiom as the links inside the page; always drawn, always live — **including on a switched-off prediction**, which is exactly the moment you want to read the claim before switching it back on. |

The knob and the link stop the click, so neither folds the row. Keyboard: Enter expands,
⌘Enter follows the link, Space is the knob when it has focus.

## Never hidden, always by date

A switched-off prediction stays in the list at its price, drawn with **less accent** — a dimmed
name, a hollow knob, the effect still printed. A prediction that has not started yet is drawn with
a **paled** knob and the same price. Nothing is removed from this list because it is off or because
it has not begun.

The list is **ordered by date, oldest first, the future below** — it is a line of the document's own
time, not a ranking by size. A prediction's date is its own `when`; if it has none, the date of the
diagnosis it rests on; if there is neither, the birth date. That is why the general curves sit at the
top: a curve dated from birth is the oldest thing in the list and stays there.

## Folded by default

The section header is a hit area and states which way it is (`▸` closed, `▾` open), and it **starts
closed**: the forecast is the number, and the number already says what the five claims add up to.
Rows inside it start folded too — a row opens on click, not on arrival.

## The sub-items

Under a prediction sit **diagnoses**, not readings:

- a diagnosis **carries no knob of its own**: it is not a second switch beside the prediction — it is
  what the prediction rests on, and the prediction's knob is the one that moves. The diagnosis line
  shows its own name, its date, its role and, when it is unconfirmed, the words "not confirmed";
- it is drawn in the diagnosis format (label, date, its own confirmation state), never re-labelled
  as a prediction;
- an analysis appears here **only if it contributes directly to the prediction and is not already
  inside a diagnosis that is listed**. In this document every `tracks` edge means "this diagnosis was
  made from this reading" — so HbA1c, fasting glucose, the lipid panels and the blood-pressure
  averages are *inside* their diagnosis and are not repeated: the blood-pressure row has **one**
  sub-item (Hypertension, stage 1), not four.

The list scrolls as one thing. A sub-list never gets its own scroll box — that fixed-height clip is
what hides half of the graph view's layer list.

## The page (W5)

`open →` puts the **prediction** in the centre column as its own view type (`prediction`), the fourth
alongside `diagnosis`, `analysis` and `summary`, on the same skeleton — and it is opened only for a
node of kind `prognosis`:

title · chips (`prediction`, `multiplier`, `N documents`) · the effect in large type with
`off 72.3 · on 70.7` · the curve drawn **with and without** (the gap is the effect) · the parameters
in the document's words (form, ratio, anchor, from, role, note) · the diagnoses it rides · the
documents, each openable · provenance.

The page prices the prediction **whatever its switch currently says** — the switch is view state, and
a reader who opened the page wants the claim's price, not zero. A switched-off prediction says so in
the note under the number.

## Two numbers, two lines

Widget 20 carries two numbers (then and now). The mini chart therefore draws **two curves** —
`with` and `without` the thing that was selected — exactly as the prediction page does. One line
against two numbers is a chart that cannot show the difference it advertises. The second curve is
**dashed and paler**: the dashes are the whole label, and no legend is drawn — a legend under a
92-pixel chart costs a line of text to say what a dash already says.

## The hypothetical diagnosis

A diagnosis that nobody made — a trend two readings suggest, a what-if the reader wants priced —
is still a **diagnosis**, with `status: "suspected"`, `confirmed: false` and a note in the document's
words. It is drawn in the record list like any other diagnosis, and every prediction resting on it
takes the **yellow** knob. The demo carries one (`cond-ckd-hypothetical`, from two eGFR readings
below 90) so the colour exists on screen instead of only in this file.

A prognosis is not "confirmed": the contract no longer demands that field of it. What can be
confirmed is the evidence a prediction stands on, and that is where the colour comes from.

## What this retired

`24 on what grounds` is gone (`RightPanel.ORDER` is four sections). The grounds live on this page,
under the claim they support: the documents that asserted it and the diagnoses it reads. A separate
list of what the forecast stood on was a second place to say the same thing, and the two could drift.

## Measured in the 2026-12-02 demo

- five predictions: `0.0` (background), `+0.1` (surveillance), `−1.0` (blood pressure),
  `−0.6` (LDL), `−1.6` (diabetes);
- switching diabetes off: `70.7 → 72.3`, row greyed, knob hollow, `open →` still coloured;
- row 43 px tall at a 397 px panel, name 254/254 px wide (no truncation), 131/131 at 300 px;
- the page: `−1.6 yr`, `off 72.3 · on 70.7`, two paths in the chart, five sections.
