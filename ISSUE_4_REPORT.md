# Issue 4 — Graph navigation loses 25 records and can leave the records sidebar blank

**Open · Release blocker for Demo 2**  
Reviewed 20 December 2026 at `d19e12f` against `dist/demo.html`. The build check passed and all 18 local source files resolved.

Two defects require independent fixes. A selected node can lead to “no record on this date”. Even when the correct record opens, the graph's collapsed sidebar can hide the records list and its recovery control.

| Selected kind | Tested | Correct ID and populated centre | Empty destination |
|---|---:|---:|---:|
| Document | 19 | 0 | 19 |
| Prognosis | 6 | 0 | 6 |
| Observation | 27 | 27 | 0 |
| Encounter | 10 | 10 | 0 |
| Condition | 6 | 6 | 0 |
| Medication | 5 | 5 | 0 |
| Procedure | 2 | 2 | 0 |
| Immunization | 3 | 3 | 0 |
| Device and allergy | 2 | 2 | 0 |
| **Total** | **80** | **55** | **25** |

**Scope of evidence.** The reporter estimated about 80% of clicks failed. The controlled sweep selected each ID once and reproduced 25/80 failures (31.25%), including every document and prognosis. These measure different things. Repeated clicks, direct 3D picking and the reporter's particular sequence remain unmeasured. The supplied screenshot shows the kidney condition in the centre and a blank left column. It supports defect B. It does not show the empty destination in A.

## A. “Open its record” drops documents and prognoses

### Reproduce

1. Open the demo, enter the graph, expand **Records** and **document**, and select the 14 March 2012 GP note (`doc-2012-03-14-gp`).
2. Click **open its record →**. The centre says “no record on this date”. The source exists at `dist/sources/gp-note-2012-03-14.pdf`.
3. Repeat with **prognosis** → `prog-ckd`. The same empty message appears. Compare with `cond-ckd-hypothetical` on 12 November 2026, which opens the diagnosis view. Date alone cannot distinguish these destinations.
4. Repeat with `doc-2019-who-le`. This citation has an explanatory note and no attachment. Its contents should still be readable.

### Cause

`buildKgNodes` includes all document nodes. In `body/index.html`, `selectKg` gives each one the same button. The button calls `setGraphView(false)` then `selectDate(dayOf(kgWhen(n) || iso(new Date())), n.id)`. This clears `state.nodeOpen` and sets `state.event`.

`StateList.events` in `body/lib/state-list.js` deliberately excludes source documents and prognoses from timeline rows. With an explicit ID, `currentRow()` only searches those rows. The lookup fails, and `renderMain()` clears the centre, removes its record ID and prints the empty-date message. The sweep recorded no thrown JS errors. A console-only check would pass.

### Recommended implementation

Create one ID-based navigation function in the source template. Resolve the destination before leaving the graph. Use the same function for graph selection, card links and linked items where they request the same destination. Keep the existing timeline inclusion rules.

| Resolved target | Action | Required visible result |
|---|---|---|
| Existing timeline row | Select the matched row's own date and ID | Correct typed view, selected row visible, matching date |
| Prognosis | Reuse the prognosis branch of `openPrediction(id)` and preserve the reader's selected date | Exact prediction, its inputs, as-of date and effect or inactive status |
| Document with attachment | Render a document detail in the centre with its own ID, title, date, provenance and source link | The exact document opens and the attachment is reachable offline |
| Document without attachment | Render its available note and citation | Readable details without a fabricated link or empty-date error |
| Unknown ID or unsupported kind | Keep the current selection and explain the unavailable destination | No jump to today, unrelated same-day record or blank screen |

- Generalize the existing `state.nodeOpen` branch in `renderMain`. It currently sends every direct-open node to `renderPrediction`. Dispatch based on kind before using it for documents. Include `node.note` for the unattached citation.
- Clear stale card/profile flags, reopen the centre and refresh the view once after setting the destination. Preserve the previous timeline position for direct details. Make Back return to that position. Keep a real empty date reachable through the timeline.
- Use explicit button labels such as “Open document” and “Open prediction”. Removing the controls or silently substituting an adjacent encounter would leave the underlying content unreachable.

## B. Collapsing graph layers hides the records list after return

### Reproduce independently

1. Start with the dashboard records column expanded. Open the graph and select `cond-ckd-hypothetical` under **Records → condition**.
2. Collapse the graph layers using `#collapse`, then click **open its record →**.
3. Confirm that the centre shows the kidney diagnosis. Inspect the left column, then resize the window. Repeat using the graph Back control instead of opening a record.

In the simulated record-open path, `#main.dataset.record` matched the condition. The left column retained class `collapsed`, its inline width was 28 px and the computed display of `#state` was `none`. After a resize the width became 236 px while `#state` remained hidden. This reproduces the blank-column state. The Back path is an additional browser test.

### Cause and fix

The graph writes `state.collapsed` and `#leftCol.collapsed`. The dashboard uses `COLLAPSE.left` and `body.left-collapsed`. The unscoped CSS selector `#leftCol.collapsed #state` hides the dashboard list after graph exit. The exit branch of `setGraphView(false)` also skips `layoutColumns()`.

1. Scope graph collapse styles to `body.graph-open #leftCol.collapsed` and its descendants. Alternatively, derive the class from `state.graph && state.collapsed` on every transition. Preserve each view's preference independently.
2. Recompute column geometry after switching the body class in both directions. Use the dashboard's expansion state when returning. An intentionally collapsed dashboard needs its visible 44 px expansion rail. An expanded dashboard needs the 236 px records list at normal desktop width.
3. After filtering the list, bring the selected row into view. Test visibility of the header, row and expand control, since the correct DOM ID alone did not catch this failure.

## Regression and release checks

- [ ] Run the sweep below against the current build to establish the failing baseline. After implementation rebuild the demo and published case from source. Run `bun run check:demo` and `bun run check:case`.
- [ ] Repeat all 80 selections. Assert the exact ID, appropriate view and visible content. Require zero empty destinations, zero wrong same-day substitutions and zero uncaught errors. Check the citation without an attachment separately.
- [ ] In a real browser, exercise the Records menu and direct canvas picking. Cover all 80 IDs through visible controls, and directly pick at least a document, a prediction, a condition and an observation in the 3D scene. Confirm that each picked ID matches its label before navigating. Record the clicked ID, resulting ID, title, view and sidebar visibility for each attempt.
- [ ] Test all four combinations of dashboard records expanded/collapsed and graph layers expanded/collapsed. Repeat with Back and record-open, before and after resize. Verify the dashboard can always be expanded without reloading. Reopen the graph and confirm its own preference survived.
- [ ] Test local-file and served builds. Capture the full window for the GP document, CKD prediction, CKD condition after graph collapse, and the same view after resize. Include a narrow window and a desktop window.
- [ ] Keep the issue open until the browser checks pass. The previous 51 forecast and panel tests exercised other behavior. Neither those tests nor a successful build validates this interaction.

## Failed IDs at the reviewed commit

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

## Reproducible DOM check

Run from the repository root with Node 26 and `jsdom@30.1.3` available to Node. Save the block as a temporary CommonJS script or pipe it to `node`. It evaluates the trusted local build, stubs rendering and skips animation frames. It clicks the graph's folder and row controls for 53 nodes. The 27 observations use a separate analyses menu, so this check calls `selectKg` directly for them. All 80 then use the real action button. WebGL hit testing, pixel layout and browser-specific behavior remain outside its coverage.

Expected before fixing: 80 attempted, 25 failed, zero uncaught errors, hidden sidebar both before and after resize, exit status 1. Treat the ID check as a minimum. The browser checks above also require correct visible content.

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
console.log(w.qa.DOC_NODES.length, failed.length, failed, errors)
pick(w.qa.DOC_NODES.find(n => n.id === 'cond-ckd-hypothetical'))
$('#collapse').click()
$('#npActs button').click()
function sidebar() {
  const display = w.getComputedStyle($('#state')).display
  console.log($('#main').dataset.record, $('#leftCol').style.width, display)
  return display !== 'none'
}
const visible = sidebar()
w.dispatchEvent(new w.Event('resize'))
const resized = sidebar()
if (failed.length || errors.length || !visible || !resized) process.exitCode = 1
w.close()
```
