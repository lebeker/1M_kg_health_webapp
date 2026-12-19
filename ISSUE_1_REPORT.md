# Issue 1 — Forecast effects disagree with the switches

**Critical · Forecast integrity · Open**  
Reproduced with the 19 December 2026 demo build and its bundled JavaScript. These are software outputs for a fictional case.

A reader sees a negative effect for colorectal surveillance. Switching it off **lowers** the forecast from 74.5 to 74.2. The interface gives the reader the wrong expectation about the direction of the change.

## Reproduce

Use Andrei's profile (UA, male, birth year 1961), select 2026-12-19 and enable all six factors. Expand “What moves it”. Disable one factor at a time, restoring it before the next test. The initial expected age is 74.47254 years. The table shows engine values rounded to two decimals. The UI displays one decimal.

| Factor | Current row effect | Age with factor off | Actual change on disabling |
|---|---:|---:|---:|
| Background | −0.77 | 76.05 | +1.57 |
| Kidney disease | −1.25 | 76.53 | +2.06 |
| Colorectal surveillance | −0.08 | 74.21 | −0.26 |
| Hypertension | −0.69 | 75.11 | +0.64 |
| Hyperlipidaemia | −0.41 | 74.90 | +0.43 |
| Diabetes | −1.00 | 75.76 | +1.29 |

For a programmatic reproduction, call `RightPanel.build` with the case nodes and edges, profile sex and region, birth `1961-01-01`, and both dates set to `2026-12-19`. Compare `sections.forecast.then` for `disabled = {}` and `disabled = { [group.id]: true }`.

## Why it happens

- In `body/lib/prognosis.js`, `evaluate` uses `yearsOf(curve)` for the headline, conditional on age already reached. It uses `lifeExpectancy(curve)` from birth for group differences. This distinction is intentional in `docs/components/prognosis.md`, but the interface presents the differences as effects on the headline.
- In `body/index.html`, `renderPrediction` calculates `ageAt` and passes `age: null` for both comparisons. The footer in `predictionList` adds individual effects even though the factors interact.
- The case note for `prog-colorectal` says the mixture is unused. The engine includes it. Its temporary survival adjustment fades out, so conditioning on survival to the selected age can reverse the effect. Matching the arithmetic alone does not establish that the model is appropriate.

## Recommended fix

1. **Define one effect for the selected date.** Use `effect = expectedAge(on) − expectedAge(off)`, holding every other switch, date, age, region and sex fixed. Label it “Effect when included”. Switching off changes the headline by the negative of that effect. Label the headline “Estimated age” and distinguish it from years remaining.
2. **Compute both scenarios in one engine helper.** Use the same curve builder and `yearsOf` for both, including the regional versus world baseline. Return both totals and the signed difference. Have the panel and detail page consume that result. Pass the selected age everywhere. Keep whole-life estimates separately labelled if still needed.
3. **Compare complete scenarios for the footer.** Subtract the all-enabled headline from the current headline at the same date. Never sum marginal effects. Mark future factors “Not active on this date” and exclude them from current effects.
4. **Resolve the mixture independently.** Check the case's intended eligibility and assumptions. If unused as documented, exclude it from the active model and preserve a separate synthetic test fixture. If intentional, document why it applies and verify the curve and conditional effect before presenting it. Do not force the sign or take its absolute value.
5. Update the component documentation and tests together. Keep uncertainty and the population basis visible next to the estimate.

## Acceptance tests

- [ ] For every active factor, the raw row effect equals the on/off headline difference within 0.000001 years. The detail page uses the same inputs and result. Round only for display.
- [ ] With the current model unchanged, the kidney row reads −2.1 years and the colorectal row +0.3 years when rounded from raw values. If the mixture is excluded, it has no active effect. Preserve the reversal as an engine regression test.
- [ ] Repeat with two switches off, with the background off, and before the first diagnosis. Verify the footer against independently recomputed totals and check that future factors cannot affect the earlier headline.
- [ ] Switching back restores the original curve and number without changing the document. Test valid survival bounds and a non-increasing curve separately from UI consistency.
