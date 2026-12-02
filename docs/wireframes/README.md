# wireframes — the components the prognosis work introduces

A wireframe is a **prerequisite**, not a deliverable: it is where the shape of a component is agreed
before someone writes markup. These three are the components the forecast brings, and the page's
current widgets are drawn against them.

| file | component | what it fixes |
|---|---|---|
| `w1-mini-accordion.svg` | **mini-accordion** — 20 forecast and 21 what-moves-it in one row, one wide at a time | replaces a glyph that swapped whole panels, which was a tab strip with the tabs hidden |
| `w2-mini-chart.svg` | **mini-chart** — the survival curve, wide and short | the number had no shape; the curve is what the number is the expectation of |
| `w3-what-moves-it.svg` | **grouped, collapsible list** — group = a prognosis, children = the inputs it reads, both switchable | replaces a flat list of five rows with no way to see what produced them |

Rendered copies: `w1-mini-accordion.png`, `w2-mini-chart.png`, `w3-what-moves-it.png`
(Chrome headless, 1000 px wide, so they can be shown without a renderer).

## the vocabulary these set

- **group** — one `prognosis` node: a strategy the document declares, with a form, parameters and a
  source. Its number is what the page computes **without** it.
- **child** — one input the group read: a diagnosis, a profile property, a measurement. A child
  switch takes that input out of that group and nothing else.
- **wide / short** — the two forms of every widget. Wide draws the curve and the tree; short keeps
  one or two numbers and a square of the curve. Short is never empty, wide is never both.
- **switch** — a view control. Nothing it does is written to the document.

## what these wireframes forbid

1. A control that swaps the whole content of a widget for another widget's content. If two widgets
   trade places, both must stay legible in the row at all times.
2. A control with no word on it. `wide ⤢` / `short ⤡` state the form and the action.
3. A "what moves it" that lists effects without the inputs behind them, or that lists measurements at
   `+0.0` beside effects that are real.
4. A curve without a reference mark for the reader's own age, or with a y axis that is not survival.
