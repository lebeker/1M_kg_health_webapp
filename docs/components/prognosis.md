# Prognosis

A prognosis is a **curve**, not a number: for every year `x` after its anchor it gives the chance the person
is still alive, `S(x)`. The chance of dying in year `x` is `S(x−1) − S(x)` — the same curve read at its slope.
The right panel shows the curve and a handful of facts about it (median year, ten-year survival); it never
shows a hazard, and there is no second kind of arithmetic behind it.

This replaces `LE_BY_SEX[sex]`. That constant is a cohort baseline with no time term: it cannot move when a
diagnosis arrives, which is the one thing the panel exists to show.

## Three forms

| form | what it is | anchor | shape |
|---|---|---|---|
| `trend` | the population's own survival for someone with the profile's properties — country, sex, age, and anything else a study keys on | birth (implicit; no cut-off to find) | smooth monotone decline; the base slope |
| `condition` | a chronic disease or a cancer, keyed to its onset | onset | multiplier on the base, or a mixture: a cure path plus a failing path |
| `threat` | an immediate danger tied to a condition and to how it is being treated | now, with a window | a hump — excess risk that starts, peaks and decays |

The cancer case is the one that needs a mixture, because there are two populations after treatment:

```
S(x) = c · S_cleared(x) + (1 − c) · S_failed(x)
```

with `weight = c` the cure fraction. `S_failed` carries the early hump; `S_cleared` returns to the base
slope and keeps the survivor's excess, so the chart shows a bump, a valley of ten to fifteen years, and a
second rise that merges into old age — produced by the arithmetic, never drawn by hand.

## The common representation

Different sources describe curves differently; the evaluator must not care. One format:

- A curve is stored **either** as a named family with 2–4 parameters (`gompertz_makeham`, `loglogistic`,
  `weibull`) **or** as points `[{t, s}]` on a one-year grid.
- On load, every curve is sampled onto the **same grid**: years 0…120 from its anchor. After that step
  everything in the engine is points. That is the "common format" that makes four strategies from four
  papers composable without a special case per source.
- Points are the compromise for anything a paper only draws: it is not a jig-saw of raw data, and it does
  not pretend to a functional form the source never gave. Monotone interpolation between points is the
  renderer's job (see `mini-chart.md`), never the engine's.

## Combining them

Exactly one node is `role: base`. If the record carries none, the page uses a declared default table and
says so in the panel — it never quietly borrows one.

| role | arithmetic |
|---|---|
| `base` | the curve everything else multiplies |
| `modifier`, `combine: multiply` | `S = S_base · S_mod` — pointwise, which is the same as adding hazards |
| `modifier`, `combine: mixture` | `S = Σ wᵢ · Sᵢ` with the weights summing to 1 |
| `event`, `combine: multiply` | the excess applies only inside `window`, and decays to nothing at its end |

Two bases enabled at once is a modelling error the page must refuse: it would multiply two populations.
The panel says which node is the base, and the toggle that would create a second one is disabled.

## Certainty is a second dimension

Every prognosis carries `certainty: 0…1` — how much the source supports *this* shape for *this* person, not
how likely the outcome is. It is drawn as a band around the curve, `opacity = 0.3 + 0.7 · certainty`, and it
can be used as a mixture weight when a strategy declares `weight_source: certainty`. It is never silently
folded into the median: a wide band and a narrow one can print the same number, and the band is where the
honesty lives.

## Papers

A paper is a `document` node: `label` = the citation, `publisher`, `link`, `when` = publication date. The
prognosis points at it with `derived_from`, exactly like an analysis points at a lab report. No new
mechanism, and the same rule holds — a fact points at a document.

`evidence` says how the number got here:

- `cited` — a paper or a table states it; the citation is in the document.
- `derived` — computed from the record itself (a trend, a rate from the person's own readings).
- `asserted` — the owner's belief, with nothing behind it.

`asserted` is allowed in the app and marked `unsourced`. It is excluded from every export. The skill that
writes one says, once, in its own words: *no scientific evidence backs this; treat it as your own belief.*
No further guarding.

## Where a prognosis appears, and where it must not

| surface | carries prognoses? |
|---|---|
| right panel — Forecast | yes, that is its subject |
| right panel — What it moves | yes, as the group headers |
| profile artifact | yes, as a summary — it is not an official document, it is what this app can say about the person |
| the Medical Card in the centre | **no** — a doctor's card carries findings, not the machine's opinion of his future |
| the exported Health Story | **no** |

Disabling a prognosis in the panel is **view state**: it changes the curve on screen, writes nothing to the
document, and leaves no trace after a reload. Removing one is a **document write** and belongs to the skill;
the panel offers a copyable instruction (*"drop prognosis `colon-recurrence` from my record"*) instead of a
delete button.

## Scenarios a reviewer runs

1. With one trend node enabled the curve is monotone and its median sits within a few years of that table's
   published `e(65)`; with none enabled the panel names the default table it used.
2. Enabling a second `base` is refused, with a sentence saying why.
3. A `condition` mixture for a cured cancer shows a bump, a valley and a second rise; the valley's depth
   changes when `weight` (the cure fraction) changes.
4. A `threat` hump is invisible outside its window and decays to nothing at the window's end.
5. Disabling a group in *What it moves* moves the median in the Forecast and restores it exactly when
   re-enabled.
6. `asserted` evidence renders marked, appears in no export, and survives a reload.
7. Certainty 0.2 draws a visibly wider band than 0.9 at the same median.
8. A record with no prognosis node at all says so and prints no number rather than a default.
