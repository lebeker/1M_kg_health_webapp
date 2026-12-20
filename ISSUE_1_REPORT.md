# Issue 1 — The forecast footer uses the wrong baseline and includes future diagnoses

**Critical · Partially fixed · Keep open**
Verified 20 December 2026 at commit `26f9af1` using the bundled engine and panel model. The dates below are fixed inputs for Andrei's fictional case. No browser interaction is required to reproduce the arithmetic.

**Impact.** Switching off the regional baseline changes the estimated age by 1.57 years, yet the footer reports “no years withheld”. In 2006, switching off a condition that has not started leaves the headline unchanged, yet the footer reports 4.3 years put back.

## What already works

Commit `d9c8d48` fixed the original mismatch between individual effects and the headline. On 19 December 2026, all six active row effects match the difference between the enabled and disabled headlines. The detail page now passes the selected age. The footer compares scenarios instead of summing marginal effects. Preserve these changes.

## Reproduction and expected results

Use the UA male profile, birth 1961-01-01. Start each row with all switches enabled, select the date and disable only the listed factors. For a future factor, you can disable it on the later date first and then move back in time. Read the selected date's “What moves it” footer.

The footer uses **all-enabled estimated age minus current estimated age**, in years. A negative result means the current scenario gives a higher estimated age. The independent reference is the headline from a fresh run on the same date with an empty disabled map. Round only after subtracting.

| Date | Switches off | Current age estimate | Footer's reference | Correct reference | Actual difference | Expected difference |
|---|---|---:|---:|---:|---:|---:|
| 2026-12-19 | Background | 76.04573 | 76.04573 | 74.47254 | 0.00000 | −1.57319 |
| 2026-12-19 | Background + diabetes | 77.47908 | 76.04573 | 74.47254 | −1.43336 | −3.00654 |
| 2006-04-18 | Hypertension | 73.75250 | 69.42201 | 73.75250 | −4.33049 | 0.00000 |
| 2012-03-14 | Diabetes | 73.86664 | 70.35367 | 73.86664 | −3.51297 | 0.00000 |
| 2026-12-19 | Kidney disease + diabetes | 78.01372 | 74.47254 | 74.47254 | −3.54118 | −3.54118 |
| 2026-12-19 | Colorectal surveillance | 74.20877 | 74.47254 | 74.47254 | +0.26377 | +0.26377 |

The last two rows are passing controls. The numbers describe the current fixture. If eligibility changes, retain the independent comparison as the acceptance criterion.

### Runnable check

Run `bun run check:demo` from the repository root, then run this block with Node 22.13 or later. It reads the distributed libraries and prints the five numeric columns above in order. At the reviewed commit it exits with status 1 after four failures and two passes.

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

## Fix 1 — Restore the regional baseline in the reference scenario

In `body/lib/prognosis.js`, `evaluate` chooses `calWorld` when the background switch is off. The current headline correctly uses that calibration. The reference call to `curveFor` omits its calibration argument, so `hazardWith` reuses the same world calibration. Re-enabling the other strategies cannot restore the regional baseline.

**Change the reference calculation to pass `calUser` explicitly.** Preserve the selected calibration for the current curve. Use the same age, sex, region, birth date and date cutoff for both scenarios. Keep the existing fallback for a region without its own table.

## Fix 2 — Exclude pending strategies from historical comparisons

The engine has already separated applicable enabled strategies (`live`), applicable disabled strategies (`skipped`) and future strategies (`pending`). The reference currently concatenates all three. That adds future diagnoses and the future mixture to the historical comparison even though the headline excludes them.

Replace the existing `allOn` and `yearsAllOn` calculation with the following change, which addresses both defects.

```js
var eligible = live.concat(skipped);
var yearsAllOn = yearsOf(curveFor(eligible, calUser));
```

- Keep the background separate from the strategy list. Its calibration determines the baseline.
- In `body/index.html`, update `predictionList` to count only applicable disabled factors in the footer. Preserve the user's switch state when moving between dates. Label pending rows “Not active on this date” and suppress their current effect. A hypothetical future effect needs a separate label.
- In `body/lib/right-panel.js`, preserve independent reference values for the selected date and today. Check both sides when navigating the timeline.
- Use explicit wording such as “Estimated age is 1.6 years higher with these switches off”. For a zero difference, say “No change at this date”. Keep the sign convention consistent between the row, detail view and footer.

## Fix 3 — Resolve whether the colorectal strategy belongs in this case

Both `kg_demo.json` and `docs/components/prognosis.md` describe `prog-colorectal` as unused. The bundled engine applies it. On 2026-12-19 its contribution is +0.26377 years. This now agrees with the switch. The remaining question is whether the demo should include the strategy at all.

**Recommended default:** follow the documented case intent. Move the unused strategy to a dedicated synthetic test fixture, or give it an explicit inactive state supported by the schema and engine. Exclude inactive strategies from both scenarios. Preserve the dated procedure and source record. Avoid interpreting free-text notes as execution flags.

If inclusion is intentional, align the case note and component documentation, explain the eligibility rule and verify the time-window model before showing the effect. The temporary survival adjustment fades with age, so conditioning on survival to the selected age can change the sign. Do not force a negative sign. Keep the reversal as a synthetic regression test independently of the demo decision.

## Why the existing tests pass

All nine tests in `scripts/prognosis-effects.test.ts` passed on the reviewed build.

- The two-switch test reads `allOn.yearsAllOn` from the control run. Change the assertion to compare **`twoOff.yearsAllOn`** with **`allOn.years`**. Include a background-off case because the existing kidney and diabetes combination passes either way.
- The historical test checks only the headline using a one-sided difference. Use an absolute tolerance for both the headline and reference. A large negative error passes a one-sided upper bound.
- The mixture exclusion test removes the node before evaluation. Add a test of the actual shipped case against the chosen eligibility rule.

## Acceptance criteria

- [ ] The runnable check exits successfully. For each tested date and switch combination, the reference matches an independent all-enabled headline within 0.000001 years.
- [ ] Cover the regional baseline alone, baseline plus another switch, two non-background switches, all off and all restored. Verify the initial curve and document are unchanged after restoring switches.
- [ ] Test the day before, on and after a strategy starts. Disabling only pending factors leaves the headline, reference and active switch count unchanged. Verify both historical and current columns.
- [ ] Every applicable row matches the raw on-minus-off result with the other switches held fixed. The detail view agrees. Keep the existing survival bounds and monotonicity checks.
- [ ] The case, documentation and tests agree on colorectal eligibility. The synthetic mixture test still exercises the reversal.
- [ ] Rebuild with `bun run build:demo`, run `bun run check:demo` and `bun test scripts/prognosis-effects.test.ts scripts/right-panel.test.ts`, then repeat the probe and verify the rendered footer at one-decimal precision.
