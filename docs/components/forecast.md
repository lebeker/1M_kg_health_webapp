# Forecast (panel section 20)

The widget that answers "how long, and what changes it". It replaces the two `74.0`s.

One panel section, split into **two sub-widgets inside a mini-accordion**: *numbers* and *chart*. Either slot
may be shown short or wide; when one goes wide the other goes short. This is a layout inside the panel, not
the panel's own collapse — the collapsed panel still shows one or two numbers and nothing else.

## Layout states

| panel | slot: numbers | slot: chart |
|---|---|---|
| collapsed (rail) | one or two numbers, vertical — unchanged | absent |
| expanded, default | **wide**: then / now / ten-year | **short**: square, two curves |
| expanded, chart wide | short: the same numbers stacked | **wide**: years on the x axis, band, legend |

The switch is a click on the short slot's header (or its icon button); a second click swaps back. Both
slots short is legal and leaves the panel as two small tiles.

## Numbers

- **short** — two numbers, one under another: *years left now* and *years left at this record's date*.
  That is the collapsed panel's content, unchanged.
- **wide** — the same two, plus **ten-year survival %** and the median's interval. The delta between then
  and now is stated in words when it is not zero: *"four years lost since the diabetes diagnosis"*.

Both numbers are quantiles of the same modelled distribution; neither is a stored constant. The panel prints
which strategy produced them, by name, and the table's edition.

## Chart

- **short** — a square: `S(x)` against years from today, one line for the record and one faint line for the
  age-only baseline, no ticks, no labels except *today* and the median. It exists to make the gap visible at
  a glance.
- **wide** — the same curves with year ticks, the certainty band, and a background wash behind the years
  where an enabled strategy is doing the work.

Rules:

- **No jig-saw.** Points are drawn with monotone interpolation, not straight segments and not free Béziers —
  the curve must not overshoot, and it must not hide where the points are.
- **The main line is a blue→red gradient** along the x axis: blue where survival is near certain, red where
  it is nearly spent. It is a picture, not a print artefact; nothing in the app depends on reading the hue.
  A second, thicker/dashed variant distinguishes the baseline, so the signal survives a monochrome screen.
- **The band is certainty**, drawn as `opacity = 0.3 + 0.7 · certainty`, not as a second curve.
- Nothing here is a control except the slot header. No dragging, no zoom, no click-to-select: the timeline
  is the navigator.

## Behaviour

1. The widget recomputes on every selection change and on every disable in *What it moves*.
2. With no prognosis in the record the widget says so in one line and prints no number.
3. With one `asserted` (unsourced) prognosis the chart marks it, and the numbers carry the same mark.
4. A single `base` strategy means the baseline curve is that strategy; the "age-only" comparison line is
   drawn from the declared default table, and the legend says which is which.
5. The panel's width never changes between short and wide states — the slots divide the panel's own width in
   the same row, and the geometry stays in `layoutColumns()`.

## Scenarios a reviewer runs

1. Default state at 1280 px: numbers wide, chart a square, both inside section 20, no horizontal scroll.
2. Clicking the chart's header swaps it wide and the numbers short; the panel's outer width is unchanged
   before and after (assert both rects).
3. Collapsing the whole panel leaves one or two numbers on the rail and no chart.
4. Disabling a group in *What it moves* changes the wide number and the curve's valley in the same frame.
5. A record with no prognosis prints "no forecast strategy in this record" and no digit.
6. The exported Health Story contains neither the numbers nor the chart.
