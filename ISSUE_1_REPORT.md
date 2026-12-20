# Issue 1 — Forecast footer uses the wrong reference when Background is off

**Critical · Open · Reviewed 20 December 2026 at `4edf35c`**

The forecast footer reports zero change when disabling Background raises the estimated age from 74.5 to 76.0. With Background and diabetes both off, it reports a 1.4-year increase instead of 3.0 years. Both failures share one cause.

| Verification | Result |
|---|---|
| Forecast and right-panel test suites | 50/50 passed |
| Independent checks against the distributed demo | 4/6 passed, up from 2/6 at `26f9af1` |
| Same checks with the proposed one-line change in memory | 6/6 passed |

The proposed change has only been tested in memory. The results below come from the bundled JavaScript for a fictional case. Rendered footer text still needs browser verification.

## Required fix — Restore the regional baseline for the reference

In `body/lib/prognosis.js`, inside `evaluate` near line 318, the engine selects `calWorld` when Background is off. This is correct for the current headline. The reference curve inherits that same calibration because the call omits its second argument. Re-enabling the other strategies therefore leaves Background switched off in the reference too.

Keep the existing `allOn` list, which already excludes pending strategies. Pass the profile calibration explicitly for the reference curve only.

```diff
-    var yearsAllOn = yearsOf(curveFor(live.length === allOn.length ? live : allOn));
+    var yearsAllOn = yearsOf(curveFor(allOn, calUser));
```

The current headline must still use the selected calibration. For any switch combination, `yearsAllOn` should equal a fresh run's `years` with an empty disabled map at the same date, age, region and sex.

## Reproduction and expected results

Use Andrei's UA male profile with birth date 1961-01-01. Start each row with all switches enabled. Select the date and disable only the listed factors. For a future factor, disable it on a later date first and move back in time.

The signed footer difference is **all-enabled estimated age minus current estimated age**, in years. A negative value means the switches increased the estimate. Round only after subtracting. The first two rows fail in the current build.

| Date | Switches off | Current estimate | Actual reference | Correct reference | Actual difference | Expected difference |
|---|---|---:|---:|---:|---:|---:|
| 2026-12-19 | Background | 76.04573 | 76.04573 | 74.47254 | 0.00000 | −1.57319 |
| 2026-12-19 | Background + diabetes | 77.47908 | 76.04573 | 74.47254 | −1.43336 | −3.00654 |
| 2026-12-19 | Kidney disease + diabetes | 78.01372 | 74.47254 | 74.47254 | −3.54118 | −3.54118 |
| 2006-04-18 | Hypertension | 73.75250 | 73.75250 | 73.75250 | 0.00000 | 0.00000 |
| 2012-03-14 | Diabetes | 73.86664 | 73.86664 | 73.86664 | 0.00000 | 0.00000 |
| 2026-12-19 | Colorectal surveillance | 74.20877 | 74.47254 | 74.47254 | +0.26377 | +0.26377 |

### Runnable check

Run `bun run check:demo` from the repository root, then run this block with Node 22.13 or later. It reads the distributed libraries and prints the five numeric columns above in order. At the reviewed commit it exits with status 1 after two failures and four passes.

```sh
node --input-type=module <<'JS'
import './dist/lib/prognosis.js'
import './dist/lib/advice.js'
import './dist/lib/right-panel.js'
import doc from './kg_demo.json' with { type: 'json' }

function forecast(date, ids) {
  const disabled = Object.fromEntries(ids.map(id => ['prog-' + id, true]))
  return RightPanel.build({
    ...doc, ...doc.meta.profile, birth: '1961-01-01',
    today: '2026-12-19', date, disabled
  }).sections.forecast.then
}
for (const [date, ...ids] of [
  ['2026-12-19', 'background'],
  ['2026-12-19', 'background', 'diabetes'],
  ['2026-12-19', 'ckd', 'diabetes'],
  ['2006-04-18', 'hypertension'],
  ['2012-03-14', 'diabetes'],
  ['2026-12-19', 'colorectal']
]) {
  const current = forecast(date, ids)
  const expected = forecast(date, []).years
  const actual = current.yearsAllOn
  const ok = Math.abs(actual - expected) < 1e-6
  console.log(date, ids.join('+'), ...[current.years, actual, expected,
    actual - current.years, expected - current.years].map(x => x.toFixed(5)),
    ok ? 'PASS' : 'FAIL')
  if (!ok) process.exitCode = 1
}
JS
```

## Close the gap in the automated tests

The two-switch assertion in `scripts/prognosis-effects.test.ts` reads `allOn.yearsAllOn` from the control run and subtracts `twoOff.years` on both sides. It never checks the reference returned by the modified run. The existing kidney and diabetes combination also leaves the regional baseline enabled.

Add this regression test inside the existing suite. Keep the existing check that interacting effects cannot simply be summed.

```ts
test('the reference restores the regional baseline for every switch state', () => {
  const expected = evalAt(AT).years
  for (const ids of [
    ['prog-background'],
    ['prog-background', 'prog-diabetes'],
    ['prog-ckd', 'prog-diabetes'],
  ]) {
    const disabled = Object.fromEntries(ids.map(id => [id, true]))
    const current = evalAt(AT, { disabled })
    expect(Math.abs(current.yearsAllOn - expected)).toBeLessThan(1e-6)
  }
})
```

## Remaining follow-ups

1. **Count eligible switches only.** In `body/index.html`, `predictionList` counts all disabled groups and uses all groups as the denominator. Derive `eligible` with `groups.filter(g => !predictionState(g, asOf).future)`, then count disabled entries within that set. Use `eligible.length` for the denominator. Keep future switches visible and preserve their saved state. Disabling only a future factor should leave the active count unchanged.
2. **Align the colorectal wording.** The detailed rationale in `docs/components/prognosis.md` now explicitly retains the strategy. The forms table and the `prog-colorectal` note in `kg_demo.json` still say “declared and unused”. Describe it consistently as an active, time-limited surveillance scenario in this fictional case. Update the stale walkthrough values in the same document. Preserve the signed effect and the reversal test. The arithmetic check does not validate the clinical assumptions.

## Acceptance checklist

- [x] Historical comparisons exclude pending strategies. Both historical probes return zero difference.
- [x] The UI code distinguishes estimated age, years remaining and effect when included. Future rows are marked inactive.
- [ ] Add the regression test and confirm it fails before the patch and passes afterward.
- [ ] Apply the calibration fix in source. Run `bun run build:demo`, `bun run check:demo` and `bun test scripts/prognosis-effects.test.ts scripts/right-panel.test.ts`. All six checks above must pass against the rebuilt distribution.
- [ ] Verify the displayed increases of 1.6 and 3.0 years for the two Background cases. Restore all switches and verify the original estimate and curve return.
- [ ] Check the active count before and after a factor starts, including when its switch was disabled on a later date.
- [ ] Align the case note, forms table and walkthrough with the documented surveillance decision.
