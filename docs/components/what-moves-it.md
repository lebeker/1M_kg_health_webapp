# 21 · what moves it — the predictions as a list, and the page behind each one

Drawn in `docs/wireframes/w4-what-moves-it.svg` (the list) and `w5-centre-prediction.svg` (the page).
Implemented in `body/index.html` (`predictionList`, `renderPrediction`).

## The row

```
▸  ◉  Type 2 diabetes                     −1.6 yr  open →
      ×1.25 · 2021 · 1 document
```

| part | what it is |
|---|---|
| `▸ ▾` | the app's own chevron in the 18×20 box. It **states** whether the sub-items are open. |
| row | the click target: expands or folds the sub-items. A chevron alone is 18 px of a 400 px row, and that hit area is the mistake the record list already made once. |
| `◉ / ○` | the knob. Filled disc = on, hollow ring = off. A click takes the prediction out of the number and the curve; the row stays, greyed, at its price. |
| name | the prediction's label, on its own line, never truncated — the meta line sits under it. |
| meta | `×1.25 · 2021` (form and onset) and `1 document` (the documents it is asserted in), muted. |
| `−1.6 yr` | **the signed effect**: `LE(all on) − LE(this one off)`. A ratio on the hazard can only take years, so a risk always reads `−`; the `+` is reserved for something that gives time back (surveillance, a treatment). `0.0` is a measurement, not a missing value. |
| `open →` | the link to the prediction's own page. Same idiom as the links inside the page; always drawn, always live — **including on a switched-off prediction**, which is exactly the moment you want to read the claim before switching it back on. |

The knob and the link stop the click, so neither folds the row. Keyboard: Enter expands,
⌘Enter follows the link, Space is the knob when it has focus.

## The sub-items

Under a prediction sit the things it reads, in two kinds that must not look alike:

- **a lever** — the condition a ratio rides (`cond-t2dm`). It has its own knob: switching it off
  switches the prediction off, because the ratio is applied *to* that condition.
- **a read input** — the records the condition was made from, found by the document's own `tracks`
  edges (HbA1c, fasting glucose). A dot, no knob: you cannot switch a lab result out of your body.

The list scrolls as one thing. A sub-list never gets its own scroll box — that fixed-height clip is
what hides half of the graph view's layer list.

## The page (W5)

`open →` puts the prediction in the centre column as its own view type (`prediction`), the fourth
alongside `diagnosis`, `analysis` and `summary`, on the same skeleton:

title · chips (`prediction`, `multiplier`, `N documents`) · the effect in large type with
`off 72.3 · on 70.7` · the curve drawn **with and without** (the gap is the effect) · the parameters
in the document's words (form, ratio, anchor, from, role, note) · the inputs it reads, in the same
order as the sub-items · the documents, each openable · provenance.

The page prices the prediction **whatever its switch currently says** — the switch is view state, and
a reader who opened the page wants the claim's price, not zero. A switched-off prediction says so in
the note under the number.

## What this retired

`24 on what grounds` is gone (`RightPanel.ORDER` is four sections). The grounds live on this page,
under the claim they support: the documents that asserted it and the inputs it read. A separate list
of what the forecast stood on was a second place to say the same thing, and the two could drift.

## Measured in the 2026-12-02 demo

- five predictions: `0.0` (background), `+0.1` (surveillance), `−1.0` (blood pressure),
  `−0.6` (LDL), `−1.6` (diabetes);
- switching diabetes off: `70.7 → 72.3`, row greyed, knob hollow, `open →` still coloured;
- row 43 px tall at a 397 px panel, name 254/254 px wide (no truncation), 131/131 at 300 px;
- the page: `−1.6 yr`, `off 72.3 · on 70.7`, two paths in the chart, five sections.
