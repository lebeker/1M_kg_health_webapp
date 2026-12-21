# Issue 4 — Back shows the previous document or prediction after choosing an analysis

**Open · Demo 2 navigation · Reviewed 21 December 2026 at `7d4e49c`**

The two original defects pass the DOM regression checks. A remaining navigation sequence still shows the wrong record. After opening a document or prediction, selecting a lab result in the graph and moving the ruler to its date, **Back restores the previous page**. No exception is thrown.

## Current results

| Path tested against `dist/demo.html` | Result |
|---|---|
| Direct node action, exact record ID and populated centre | 80/80 passed, previously 55/80 |
| Sidebar state across both dashboard widths, both graph widths, Back and record-open, before and after resize | 8/8 combinations passed |
| Analyses menu after ordinary timeline navigation | 27/27 passed |
| Document → graph → analysis → point ruler → Back | Failed, previous document remained |
| Prediction → graph → analysis → point ruler → Back | Failed, previous prediction remained |

The build check passed and all 18 local source files resolved. The navigation, graph and card suites passed 66 tests. The interaction results above come from the separate DOM probe below. Real browser layout and canvas picking remain unverified.

## C. Reproduce the remaining defect

1. Open the graph and expand **Records**. Under **document**, select the 18 April 2006 check-up and click **Open the document**. Confirm its title is in the centre.
2. Reopen the graph. Under **Records → analyses**, select **Lipid panel** dated 18 April 2006 (`obs-lipids-2006`).
3. Click **point the ruler at this date**, then **Back** in the graph.
4. Repeat from the kidney prediction (`prog-ckd`) instead of the check-up. Use the same lipid panel.

| Starting page | Expected centre after Back | Observed record ID | Observed view |
|---|---|---|---|
| Check-up document | `obs-lipids-2006` · analysis | `doc-2006-04-18-checkup` | document |
| Kidney prediction | `obs-lipids-2006` · analysis | `prog-ckd` | prediction |

The check-up and lipid panel share a date. A date-only assertion would miss the wrong destination. Check `#main.dataset.record`, `#main.dataset.view`, the visible title and the selected row together.

## Cause and recommended fix

In `body/index.html`, `openNodeRecord` stores a document or prediction ID in `state.nodeOpen`. The Analyses menu has a separate handler. `selectAnalysis` sets `state.event`, and “point the ruler at this date” writes `state.date` directly. Neither clears the previous direct page. On graph exit, `renderMain` checks `state.nodeOpen` before the timeline row, so the old page wins.

**Use the existing date-selection path when the reader commits the analysis selection.** In `selectAnalysis`, replace the body of the ruler action near line 1878.

```diff
 add("point the ruler at this date", () => {
-  state.date = iso(a.at); paintFade(); buildTimeline(); refreshPick();
+  selectDate(a.at, a.id);
 });
```

`selectDate` already clears `state.nodeOpen`, sets the date and exact event ID together, closes competing views and refreshes the timeline. Keep graph Back independent of this reset. A reader who only opens the graph to look around should still be able to return to the original page.

**In-memory verification.** With only the one-line substitution above, the same probe exited with status 0. Both failing routes reached the correct analysis, and all direct actions, sidebar checks and ordinary menu selections still passed. The application files were unchanged.

### Why the earlier sweep missed this

The direct sweep sends observations through `selectKg`. The Analyses menu calls `selectAnalysis` instead. Even testing that menu after a regular row leaves `state.nodeOpen` empty, so the conflict only appears when the test starts on a direct page. Add both sequences as persistent integration tests with no reload between steps.

## A and B. Original defects now passing in the DOM

- **A — Empty destinations.** At `d19e12f` all 19 documents and six prognoses went through a timeline lookup that excluded them. Commit `7d4e49c` routes by ID to a timeline row, document detail or prediction. All 25 former failures now open their own ID with content. The original ID list is retained below.
- **B — Blank sidebar.** The graph's collapse class previously hid the records list even after resize. Commit `17f24e6` scopes the styles to the graph and recalculates layout on exit. The kidney condition now returns to the expanded 236 px list or the user's 44 px dashboard rail. The original reproduction used `cond-ckd-hypothetical`, collapsed graph layers, then opened the record and resized.

## Acceptance checklist

- [x] Verify all 80 direct destinations, including 19 documents and six predictions.
- [x] Exercise all eight sidebar transitions and resize in the DOM.
- [x] Exercise all 27 analysis menu rows from ordinary timeline navigation.
- [x] Add the two failing sequences to the automated suite. Confirm both fail on the reviewed build and pass on the rebuilt distribution. Require the exact analysis ID and view, a visible lipid panel, the selected 18 April 2006 row and matching ruler date. — `scripts/probe-analysis-commit.mjs` now asserts the page id, the view, `/lipid/i` on the page, exactly one `.on` row and its `data-record`, and the ruler text `2006-04-18 · 45 y`; it runs under `bun test` via `scripts/analysis-commit.test.ts`.
- [x] Verify Back without a committed selection still restores the original document or prediction. Repeat with a different-day analysis and multiple records sharing a date. — the probe does it from a document *and* a prediction, choosing `obs-lipids-2009` (a page that is not the one the reader was on); a second check commits `obs-glucose-2006` on a day that also holds `obs-lipids-2006` and a visit, and requires exactly one marked row, the glucose one.
- [x] Run `bun run check:demo`, `bun run check:case` and the probe below. Require zero failures and zero uncaught errors. — both checks current; probe: 81 sequences, 0 wrong, 0 errors; `bun run test` 1067 pass / 0 fail. (A bare `bun test` also walks `dist/app/tools/*.test.mjs`, stale copies of tests from an old build; they are not part of the suite and are the only two failures it reports.)
- [x] In a real browser, exercise the local and served builds through visible controls. Check the 80 destinations, including the unattached citation and source links. Directly pick a document, prognosis, condition and observation on the canvas. Record the picked ID and the rendered destination. — `scripts/acceptance-issue4.mjs` (Chrome via `playwright-core`): 80/80 destinations through the graph's own rows and action button; canvas clicks at the page's own projection open `doc-2006-04-18-checkup → document`, `prog-ckd → prediction`, `cond-hypertension → diagnosis`, `obs-lipids-2006 → analysis`.
- [x] Capture both failing paths after repair and verify sidebar controls at desktop and narrow widths, before and after resize. Confirm the selected row is visible and both views retain their collapse preferences. — `docs/img/issue4-from-document.jpg`, `docs/img/issue4-from-prediction.jpg`; columns read 236 px at 1440, still 236 px at 900, and 236 px after returning to 1440.

### How the acceptance run works

```
bun run build:demo && bun run build:case      # the served copy must be this build
node scripts/acceptance-issue4.mjs http://127.0.0.1:8124/case.html
node scripts/acceptance-issue4.mjs            # against the published Pages build
```

Two hooks exist for it and for nothing else: `window.__nodeScreen(id)` returns where the page's own camera projects a node, and `window.__pickAt(x, y)` returns what the canvas would answer at that point. The run clicks at those coordinates with real pointer events, so the assertion is about the app's own hit-testing, not about a function called behind its back.

One pitfall cost an hour and is worth writing down: the camera eases for 1.2 s after the graph opens, and a projection taken mid-ease is stale by the time a script clicks — the click lands on empty space and *clears* the selection. A human presses on what they see, and `pointerdown` freezes the camera, so this is a harness problem, not a product defect. The harness now samples the projection twice, 140 ms apart, and only clicks when it has stopped moving.

The `<link rel="icon" href="data:,">` on the page is there because a page with no icon asks for `/favicon.ico` and logs a 404 that the acceptance run counts as a console error.

## Runnable regression check

Run from the project root with Node 26 and `jsdom@30.1.3` available. Save the block as a CommonJS script or pipe it to `node`. It evaluates the trusted local build and stubs WebGL and layout-dependent APIs. It first tests direct actions on 53 menu entries and 27 observation nodes, then tests the separate Analyses menu and the two previous-page sequences.

At the reviewed commit the first two failure counts are zero. The final list contains exactly the two wrong IDs above, `errors` is empty and the process exits with status 1.

```js
const { JSDOM } = require('jsdom')
const fs = require('node:fs')
const { pathToFileURL } = require('node:url')
const file = 'dist/demo.html'
const html = fs.readFileSync(file, 'utf8')
  .replace(/<script id="kg-models"[^>]*>.*?<\/script>/s, '')
const dom = new JSDOM(html, {
  runScripts: 'outside-only', pretendToBeVisual: true, url: pathToFileURL(file).href
})
const w = dom.window, d = w.document
w.ResizeObserver = class { observe() {} disconnect() {} }
w.requestAnimationFrame = () => {}
w.HTMLElement.prototype.scrollIntoView = () => {}
w.HTMLCanvasElement.prototype.getContext = () => new Proxy({
  measureText: () => ({ width: 33 })
}, { get: (obj, key) => obj[key] || (() => {}) })
for (const el of d.scripts) {
  if (el.src) w.eval(fs.readFileSync('dist/' + el.getAttribute('src'), 'utf8'))
  else if (!el.type || el.type === 'text/javascript') {
    w.THREE.WebGLRenderer = class {
      domElement = d.createElement('canvas')
      setSize() {}
      setPixelRatio() {}
      render() {}
    }
    w.eval(el.textContent + '\nwindow.qa = { selectKg, DOC_NODES }')
  }
}
const $ = s => d.querySelector(s)
const errors = [], failed = []
w.addEventListener('error', e => { errors.push(e.message); e.preventDefault() })
function pick(n) {
  $('#openGraph').click()
  if (n.kind === 'observation') return w.qa.selectKg(n)
  if (!$('.folder[data-kind]')) $('[data-layer="kg"] .chev').click()
  const selector = '[data-kg="' + n.id + '"]'
  if (!$(selector)) $('.folder[data-kind="' + n.kind + '"]').click()
  $(selector).click()
}
for (const n of w.qa.DOC_NODES) {
  pick(n)
  $('#npActs button').click()
  if ($('#main').dataset.record !== n.id || !$('#mainBody').textContent.trim()
      || d.body.classList.contains('graph-open')) {
    failed.push([n.id, $('#mainKicker').textContent])
  }
}
const nodes = w.qa.DOC_NODES
console.log('Direct destinations', nodes.length, 'failures', failed.length)
const condition = nodes.find(n => n.id === 'cond-ckd-hypothetical')
for (const left of [false, true]) for (const fold of [false, true]) {
  for (const back of [false, true]) {
    if (d.body.classList.contains('left-collapsed') !== left)
      $(left ? '#collapseLeft' : '#expandLeft').click()
    pick(condition)
    if ($('#leftCol').classList.contains('collapsed') !== fold) $('#collapse').click()
    $(back ? '#graphBack' : '#npActs button').click()
    for (const resize of [false, true]) {
      if (resize) w.dispatchEvent(new w.Event('resize'))
      if ($('#leftCol').style.width !== (left ? '44px' : '236px') ||
          w.getComputedStyle($('#state')).display === 'none' ||
          d.body.classList.contains('graph-open'))
        failed.push({ left, fold, back, resize })
    }
  }
}
if (d.body.classList.contains('left-collapsed')) $('#expandLeft').click()
function analyze(id, origin) {
  $('#openGraph').click()
  if ($('#leftCol').classList.contains('collapsed')) $('#collapse').click()
  if (!$('.folder[data-kind]')) $('[data-layer="kg"] .chev').click()
  if (!$('[data-analysis]')) $('.folder[data-kind="observation"]').click()
  $('[data-analysis="' + id + '"]').click()
  $('#npActs button').click()
  if (d.body.classList.contains('graph-open')) $('#graphBack').click()
  const main = $('#main')
  if (main.dataset.record !== id || main.dataset.view !== 'analysis' ||
      !$('#mainBody').textContent.trim() || d.body.classList.contains('graph-open'))
    failed.push({ origin, expected: id, actual: main.dataset.record, view: main.dataset.view })
}
for (const n of nodes.filter(n => n.kind === 'observation')) analyze(n.id, 'ordinary row')
console.log('Failures before direct-page sequences', failed.length)
for (const origin of ['doc-2006-04-18-checkup', 'prog-ckd']) {
  pick(nodes.find(n => n.id === origin))
  $('#npActs button').click()
  if ($('#main').dataset.record !== origin) throw Error('Could not open ' + origin)
  analyze('obs-lipids-2006', origin)
}
console.log({ failed, errors })
if (failed.length || errors.length) process.exitCode = 1
w.close()
```

## Historical regression set — failed at `d19e12f`, passing at `7d4e49c`

**Documents (19)**

- `doc-2006-04-18-checkup`
- `doc-2009-05-20-lab`
- `doc-2011-02-15-diary`
- `doc-2012-03-14-gp`
- `doc-2014-06-03-lab`
- `doc-2016-09-14-lab`
- `doc-2016-09-20-gp`
- `doc-2019-05-20-audiology`
- `doc-2019-08-12-er`
- `doc-2019-08-20-cardio`
- `doc-2019-who-le`
- `doc-2021-03-30-lab`
- `doc-2021-04-08-gp`
- `doc-2023-05-16-colonoscopy`
- `doc-2024-02-13-diabetes`
- `doc-2024-10-15-vaccination`
- `doc-2024-10-16-self-note`
- `doc-2025-11-04-diary`
- `doc-2026-11-19-cardio`

**Prognoses (6)**

- `prog-background`
- `prog-ckd`
- `prog-colorectal`
- `prog-diabetes`
- `prog-hyperlipidaemia`
- `prog-hypertension`
