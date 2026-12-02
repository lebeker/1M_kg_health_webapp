# Mini-chart

One curve or two, drawn from the survival points the prognosis engine hands over, at whatever width its slot
gives it. SVG, no library.

## What it draws

- Input: `points: [{t, s}]`, one per year from the anchor, plus an optional `band: {low[], high[]}` and an
  optional comparison series.
- **Smoothing: monotone cubic (Fritsch–Carlson)** — a monotone cubic interpolation passes exactly through every
  point, never overshoots, and cannot invent an oscillation between two samples. Straight segments look like a
  jig-saw at 300 px; a free Bézier ("smoothed dots") silently moves the line off its data and rounds off the
  sharp corner that matters most — the peak of a recurrence hump. Monotone cubic is the compromise: no saw
  teeth, no invented shape, and the peak stays where the number says it is.
- Axis: x = years from today (or from the anchor, for a record-scoped chart), y = `S` from 0 to 1, both
  unlabelled in short form.
- **Gradient stroke** along x: blue (`#2f6feb`) at the certain end to red (`#c0342b`) as the remaining years
  shorten. A second series (the age-only baseline) is drawn thinner and dashed so the two are distinguishable
  without colour.
- **Certainty band**: an area between the low and high curves, filled at `opacity = 0.3 + 0.7 · certainty`.
  Never drawn as a separate solid line.
- Wide form adds year ticks every 10 years, a `today` marker, a marker at the median, and the legend:
  *"this record"*, *"age only"*, plus the strategy names currently enabled.

## Sizes

| form | size | content |
|---|---|---|
| short | square, edge = the mini-accordion row's short width | the curve(s), nothing else; no ticks, no legend |
| wide | the slot's remaining width, ~120 px tall | ticks, band, wash, legend |

## Rules

- The chart is **not** a control. No hover-to-select, no click-to-navigate, no zoom. The timeline navigates;
  this draws. A tooltip on hover is allowed and shows the year and the survival value.
- A background **wash** marks the years where an enabled strategy contributes most (the hump's window, the
  years the modifier bites). It is a tint behind the plot area, not a bar chart.
- With no data the component renders an empty frame with one sentence, never a zero line — a flat line at 0
  reads as a finding.
- Colour is decoration: every distinction the chart makes (this record vs age-only, enabled vs disabled,
  certain vs uncertain) must also exist in thickness, dash or label.

## Scenarios a reviewer runs

1. Short form at the panel's narrowest width is square, shows both curves, and overflows nothing.
2. The curve passes exactly through each stored point: sample three years and compare the drawn path's y at
   that x with the data (±0.5 px).
3. A two-point spike (an acute hump) survives the smoothing: its peak's height is the data's peak, not lower.
4. Certainty 0.2 vs 0.9 draws visibly different band opacity at the same median.
5. Baseline and record lines are distinguishable in a greyscale screenshot.
6. Empty input renders one sentence and no path element.
