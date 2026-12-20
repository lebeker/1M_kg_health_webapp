# prognosis — the engine behind the number

**What it is.** A survival curve `S(x)` — the chance of being alive at age `x` — built from `prognosis`
nodes in the document. Everything the panel shows falls out of it: the expected age at death (the
number in widget 20), the curve drawn under it, and how much each declared strategy is worth (the
rows in widget 21). `f(x) = S(x-1) - S(x)` is the distribution over the year of death; the panel draws
`S`, never the hazard, because a reader asks *how long*, not *what is my instantaneous risk*.

**How the number is read.** The headline is `age + remaining(curve, age)` — the reader's expectation,
not a newborn's. A curve calibrated to e0 at birth would otherwise print 62 for somebody standing
at 65, which is how a forecast ends up burying a living person. `remaining()` integrates from the
whole year the reader has reached and subtracts the fraction already lived: on a one-year grid,
65.6 used to drop the whole 65 bucket and lose a full year of life. Prices on the rows are the unconditional
difference `LE(with) − LE(without)` over a whole life: a property of the claim, identical in the list
and on the page, and unchanged by the switch.

**What it is not.** The template holds no medical knowledge. Every number comes from the file: a
strategy names its form, its parameters and the source it came from. A document without a prognosis
falls back to the old table-plus-track behaviour, and a document with no records still says
*not enough data*.

## the four forms

| form | what it does | in the case document |
|---|---|---|
| `background` | Gompertz–Makeham `h(x) = A + B·exp(c·(x−x₀))` fitted to **two published numbers per group** — e0 and e65, the years left at 65. The file carries `params.life_expectancy[region][sex] = {e0, e65}`; the `world` row is the default behind it, so switching the person's own curve off leaves a general trend, never a population with no mortality. One anchor is not enough: fitting e0 alone lets the constant hazard absorb the gap, which flattens the curve — 44 % of a cohort dead before 65 and sixteen years handed to the survivors, both wrong, cancelling in the one number being fitted. With e0 and e65 the same family has to pass through the age the reader is standing on. | one, `role: base`, table `world/UA/US × male/female` (UN WPP 2024, 2019 estimates) |
| `multiplier` | a hazard ratio applied **from the day the matching condition started**, for every year after it. `applies_to` must match *every* criterion it declares. | hypertension 1.12, hyperlipidaemia 1.08, type 2 diabetes 1.25 |
| `mixture` | a weighted second path with a window: share `1−c` fails inside the window, share `c` carries on | an active, time-limited surveillance scenario here — a 6 mm tubular adenoma fully removed is surveillance, not a cancer path |
| `shift` | a declared offset in years, for a strategy that only ever claimed "about five years" | none yet |

**Disable ≠ delete.** Switching a row off is view state: the engine recomputes the curve without that
strategy and writes nothing. The row's number is the honest attribution — the page computed itself
without it.

## the case document, measured

| date | number | why |
|---|---|---|
| 2006-04-18 | **73.75** | the group's curve, no condition yet |
| 2012-03-14 | **73.87** | hypertension lands and ages with the reader |
| 2016-09-20 | **74.20** | hyperlipidaemia lands |
| 2021-04-08 | **74.17** | type 2 diabetes lands |
| 2026-12-19 | **74.47** | the reader's today |
| 2026-12-19, every strategy off | **80.95** | the group's curve alone, nothing declared on top |

Each switch moves the number: type 2 diabetes off → 74.5 → 75.8 in the built page, and Background
off → 74.5 → 76.0, because the reference is pinned to the reader's own row (see below).

## what the headline and the rows say

The headline is an **estimated age at death**, and it says so: `74.5 · estimated age`, with
`8.9 years remaining` under it at the same date. It used to print `74.5 years` — an age wearing the
unit of a duration, which a reader at 65 has no choice but to read as nine years left. The two
readings are now both on the cell, one under the other, and the prediction page repeats them with
the basis beside them: `estimated age 74.5 at 2026-12-19 · 8.9 years remaining · UA · male · UN WPP
2024, 2019 estimates, medium variant`.

A row that has not started on the date being read prints **— · not active on this date**, and is
left out of both the current estimate and the "every switch on" comparison: a strategy dated 2030
cannot withhold years from a page read in 2026.

## what a row's number means

A row is the **effect when included**: the same page at the same date, same age, same switches,
with that strategy on, minus the same page with it off. Nothing else changes between the two
scenarios, and the difference is computed inside the engine, so the row and the headline are one
measurement rather than two that are supposed to agree.

ISSUE_1 was that they were two: the row was priced from birth (`lifeExpectancy`) while the headline
was conditional on the age already reached, so a strategy with a **negative** row could still
**lower** the estimate when switched off — the screen taught the reader the wrong direction. The
colorectal surveillance now reads **+0.3**: switching it off takes the page from 74.5 to 74.2, and
that is the reversal the report asked to preserve, not a sign to be forced.

The footer is the same rule at scenario scale: what the switches withhold is *the page with them
all on, minus the page as it stands*. It is never the sum of the rows — the factors interact, and
one of them pays back more than it costs, so a sum is a number no scenario produces.

## the mixture, resolved rather than forced

`prog-colorectal` is a mixture: 98.5 % cured, the rest running a 2.4 excess hazard for six years
after the polypectomy of 2023-05-16. Its note calls it "declared and unused", and the engine applies
it — a contradiction the report asked to settle rather than paper over. Settled as **intentional**,
because the procedure is in the record and a surveillance path is what a removed 6 mm adenoma
carries; "unused" describes what it is *not* (a cancer path), not that it is inert. Two things make
that safe to print:

- the effect is **conditional on the date** — the window closes in 2029, and read at 2032 the row is
  worth 0.00, so `+0.3` is a property of 2026 and not a constant with a wrong sign;
- the sign is **derived**, never forced: `a fixed proportion carries on` means a few paths run a
  higher hazard for six years and the rest are cured, which is why conditioning on survival to 65
  can pay a little back. Switching it off lowers the page by exactly 0.3.

If the document ever means "inert", the row must go with it: an unused strategy has no effect, and
a test that only matches arithmetic would not notice.

## two defects this cost, both worth remembering

1. **A hazard ratio that starts at birth is a lie.** Applying the multiplier to the whole life made
   the page promise a death before the age the reader had already reached (63.4 years at 65). The
   ratio now starts at the condition's own date; the curve cannot fall below where the reader stands.
2. **`applies_to` is a conjunction, not a disjunction.** With `kinds: [condition]` OR-ed against
   labels, every ratio rode every condition in the file — three strategies all matched blood pressure
   and the curve dropped as if the page had one disease, not three. Every declared criterion must
   hold. A related trap: a condition's `when` is `{from, to}`, and `String({from})` is
   `"[object Object]"`, which compares as *later* than every date and silently dropped those
   conditions; dates are read through one `dayOf()`.

## scenarios

| # | do this | expect |
|---|---|---|
| 1 | open the page on `today summary` | widget 20 prints ~70.7, the curve runs blue→red, a dashed hairline marks the reader's age |
| 2 | click the 2006 check-up | the same widget prints 74.0 — no condition existed yet — and the curve sits higher |
| 3 | widen *what moves it* | five rows: background ±0.0, colorectal −0.1 (gains), hypertension +1.0, LDL +0.6, diabetes +1.6 (loses) |
| 4 | switch type 2 diabetes off | the number rises to ~72.3, the curve redraws, the row's circle empties; nothing is written to the document |
| 5 | switch all four strategies off | the number returns to the 74.0 baseline — the table, nothing else |
