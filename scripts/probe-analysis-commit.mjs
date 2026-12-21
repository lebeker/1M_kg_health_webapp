#!/usr/bin/env node
/**
 * ISSUE_4, the third defect — Back shows the page you came from, not the analysis you chose.
 *
 * The two earlier defects were about the graph's own action and the folded column. This one is a
 * state conflict the direct sweep cannot see: a document or a prediction opened by its own link
 * stores its id in `state.nodeOpen`; the Analyses menu had a separate handler that wrote
 * `state.date` and left `state.nodeOpen` standing; `renderMain` reads `state.nodeOpen` first, so
 * the graph's Back restored the old page. The dates matched, so a date-only assertion passed —
 * the record was simply wrong.
 *
 * This probe boots `dist/demo.html` the way a browser does, presses the visible controls in that
 * order, and reads what the centre actually carries. No reload between steps: the conflict only
 * exists when the page keeps its state.
 *
 * Run: node scripts/probe-analysis-commit.mjs   (jsdom, a devDependency; needs `bun run build:demo`)
 * Exit: 0 when every sequence lands on the record it asked for, 1 otherwise.
 */
import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const artifact = ROOT + 'dist/demo.html'
const html = readFileSync(artifact, 'utf8')
  .replace(/<script id="kg-models"[\s\S]*?<\/script>/g, '')

const dom = new JSDOM(html, {
  runScripts: 'outside-only',
  pretendToBeVisual: true,
  url: new URL('file://' + artifact).href,
})
const w = dom.window
const d = w.document
const errors = []
w.addEventListener('error', (e) => { errors.push(String(e.message)); e.preventDefault() })
w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }
w.requestAnimationFrame = () => 0
w.cancelAnimationFrame = () => {}
w.HTMLElement.prototype.scrollIntoView = () => {}
w.HTMLCanvasElement.prototype.getContext = () => new Proxy(
  { measureText: () => ({ width: 33 }), createLinearGradient: () => ({ addColorStop() {} }) },
  { get: (o, k) => o[k] || (() => {}) },
)

for (const el of d.scripts) {
  if (el.src) {
    w.eval(readFileSync(ROOT + 'dist/' + el.getAttribute('src'), 'utf8'))
  } else if (!el.type || el.type === 'text/javascript') {
    w.THREE.WebGLRenderer = class {
      domElement = d.createElement('canvas')
      setSize() {} setPixelRatio() {} render() {} dispose() {}
    }
    w.eval(el.textContent + '\nwindow.qa = { selectKg, DOC_NODES, state }')
  }
}

const $ = (s) => d.querySelector(s)
const centre = () => ({
  record: $('#main').dataset.record,
  view: $('#main').dataset.view,
  text: $('#mainBody').textContent.trim(),
})
/** Failures print the destination and the first words of the page — never the whole record. */
const brief = (got) => ({ record: got.record, view: got.view, head: got.text.slice(0, 60) })
const fail = (entry) => failed.push({ ...entry, ...brief(centre()) })

function pick(node) {
  $('#openGraph').click()
  if (node.kind === 'observation') return w.qa.selectKg(node)
  if (!$('.folder[data-kind]')) $('[data-layer="kg"] .chev').click()
  const selector = `[data-kg="${node.id}"]`
  if (!$(selector)) $(`.folder[data-kind="${node.kind}"]`).click()
  $(selector).click()
}

function chooseAnalysis(id) {
  $('#openGraph').click()
  if ($('#leftCol').classList.contains('collapsed')) $('#collapse').click()
  if (!$('.folder[data-kind]')) $('[data-layer="kg"] .chev').click()
  if (!$('[data-analysis]')) $('.folder[data-kind="observation"]').click()
  $(`[data-analysis="${id}"]`).click()
  $('#npActs button').click()
  if (d.body.classList.contains('graph-open')) $('#graphBack').click()
}

const nodes = w.qa.DOC_NODES
const analyses = nodes.filter((n) => n.kind === 'observation')
const byId = (id) => nodes.find((n) => n.id === id)
const failed = []

for (const origin of ['doc-2006-04-18-checkup', 'prog-ckd']) {
  const page = byId(origin)
  if (!page) throw new Error(`the document carries no ${origin}`)
  pick(page)
  $('#npActs button').click()
  if (centre().record !== origin) fail({ step: 'open', expected: origin })
  chooseAnalysis('obs-lipids-2006')
  const got = centre()
  if (got.record !== 'obs-lipids-2006' || got.view !== 'analysis' || !got.text) {
    fail({ step: 'analysis after page', from: origin, expected: 'obs-lipids-2006' })
  }
  /* the page is not enough: the row has to be the marked one and the ruler has to stand on the day.
     A wrong page with the right date passed the first sweep; the row and the ruler are what the
     reader compares against each other. */
  const marked = [...d.querySelectorAll('#stateRows .srow.on')].map((el) => el.dataset.record)
  if (marked.length !== 1 || marked[0] !== 'obs-lipids-2006') {
    fail({ step: 'marked row', from: origin, marked })
  }
  if (!/2006-04-18/.test($('#tlDate').textContent)) fail({ step: 'ruler date', from: origin })
  if (!/lipid/i.test(got.text)) fail({ step: 'lipid panel not on the page', from: origin })
  if (d.body.classList.contains('graph-open')) fail({ step: 'graph still open', from: origin })
}

/* Back without committing anything must still restore the page the reader left: looking around
   the graph may not destroy it. Both origins, and an analysis on another day — a page that is not
   the one the reader was on, so a Back that only remembers the date cannot pass. */
for (const [origin, view] of [['doc-2006-04-18-checkup', 'document'], ['prog-ckd', 'prediction']]) {
  pick(byId(origin))
  $('#npActs button').click()
  $('#openGraph').click()
  if (!$('.folder[data-kind]')) $('[data-layer="kg"] .chev').click()
  if (!$('[data-analysis]')) $('.folder[data-kind="observation"]').click()
  $('[data-analysis="obs-lipids-2009"]').click()
  $('#graphBack').click()
  {
    const got = centre()
    if (got.record !== origin || got.view !== view) fail({ step: 'back without commit', expected: origin })
  }
}

/* two records on one day: the marked row has to be the analysis that was chosen, not its neighbour */
chooseAnalysis('obs-glucose-2006')
{
  const marked = [...d.querySelectorAll('#stateRows .srow.on')].map((el) => el.dataset.record)
  if (centre().record !== 'obs-glucose-2006' || marked.length !== 1 || marked[0] !== 'obs-glucose-2006') {
    fail({ step: 'same-day row', expected: 'obs-glucose-2006', marked })
  }
}

/* Every analysis row, from a plain timeline row and from both kinds of direct page. */
const swept = []
for (const node of analyses) {
  chooseAnalysis(node.id)
  const got = centre()
  swept.push([node.id, got.record])
  if (got.record !== node.id || got.view !== 'analysis' || !got.text) {
    fail({ step: 'menu row', expected: node.id })
  }
}
for (const origin of ['doc-2006-04-18-checkup', 'prog-ckd']) {
  pick(byId(origin))
  $('#npActs button').click()
  for (const node of analyses) {
    chooseAnalysis(node.id)
    const got = centre()
    if (got.record !== node.id || got.view !== 'analysis' || !got.text) {
      fail({ step: 'menu row after page', from: origin, expected: node.id })
    }
  }
}

console.log(`analyses committed from a row and from both pages: ${swept.length * 3} sequences`)
console.log(`graph-open at the end: ${d.body.classList.contains('graph-open')}`)
console.log(`errors: ${errors.length}`, errors)
if (failed.length) {
  console.log(`wrong destinations: ${failed.length}`, failed)
  process.exitCode = 1
} else {
  console.log('every sequence landed on the record it asked for')
}
w.close()
