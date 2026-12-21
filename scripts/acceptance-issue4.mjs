#!/usr/bin/env node
/**
 * The ISSUE_4 acceptance run, in a real browser against the served build.
 *
 * The report's checklist asks for things jsdom cannot answer: the served pages, the visible controls,
 * and a direct pick on the canvas. This script opens the published `case.html` in Chrome, and:
 *
 *   1. walks all 80 destinations through the graph's own UI (open graph → click the node's row →
 *      press the page action) and records the id, the view and whether the centre has content;
 *   2. runs the two sequences the report names (document → analysis → point the ruler → back, and
 *      prediction → analysis → back), checking the exact id, the view, the marked row and the ruler;
 *   3. picks a document, a prognosis, a condition and an observation by clicking their node on the
 *      canvas at the screen position the page's own camera projects them to;
 *   4. exercises the columns at desktop and narrow widths, before and after a resize.
 *
 * Run: node scripts/acceptance-issue4.mjs [url]     (default: the live Pages build)
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

mkdirSync('docs/img', { recursive: true })

const URL_UNDER_TEST = process.argv[2] || 'https://lebeker.github.io/1M_kg_health_webapp/case.html'
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'

const browser = await chromium.launch({ executablePath: CHROME, headless: true,
  args: ['--use-gl=angle', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })

const errors = []
page.on('pageerror', (e) => errors.push(String(e.message)))
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })

await page.goto(URL_UNDER_TEST)
await page.waitForSelector('#stateRows .srow', { timeout: 60_000 })

const nodes = await page.evaluate(() => DOC_NODES.map((n) => ({ id: n.id, kind: n.kind })))
const centre = () => page.evaluate(() => ({
  record: document.getElementById('main').dataset.record,
  view: document.getElementById('main').dataset.view,
  text: document.getElementById('mainBody').textContent.trim(),
}))
const waitMain = async (id) => page.waitForFunction(
  (want) => document.getElementById('main').dataset.record === want, id, { timeout: 10_000 })

/** Open the graph and reach the node's row: the same clicks a reader makes. */
async function pick(node) {
  await page.click('#openGraph')
  await page.waitForTimeout(120)
  if (await page.locator('#leftCol.collapsed').count()) await page.click('#collapse')
  if (!(await page.locator('.folder[data-kind]').count())) {
    await page.click('[data-layer="kg"] .chev')
    await page.waitForTimeout(120)
  }
  if (node.kind === 'observation') {
    if (!(await page.locator('[data-analysis]').count())) {
      await page.click('.folder[data-kind="observation"]')
      await page.waitForTimeout(120)
    }
    await page.click(`[data-analysis="${node.id}"]`)
  } else {
    if (!(await page.locator(`[data-kg="${node.id}"]`).count())) {
      await page.click(`.folder[data-kind="${node.kind}"]`)
      await page.waitForTimeout(120)
    }
    await page.click(`[data-kg="${node.id}"]`)
  }
  await page.click('#npActs button')
  await page.waitForTimeout(80)
  if (await page.locator('body.graph-open').count()) await page.click('#graphBack')
}

/* 1. all 80 destinations, through the UI */
const failures = []
for (const node of nodes) {
  await pick(node)
  await waitMain(node.id).catch(() => {})
  const got = await centre()
  if (got.record !== node.id || !got.text || got.view === 'undefined') {
    failures.push({ step: 'destination', expected: node.id, ...got, head: got.text.slice(0, 40) })
  }
}
console.log(`destinations: ${nodes.length}, failures: ${failures.length}`)

/* 2. the two sequences from the report, with the row and the ruler in the assertion */
for (const origin of ['doc-2006-04-18-checkup', 'prog-ckd']) {
  await pick(nodes.find((n) => n.id === origin))
  await waitMain(origin)
  await page.click('#openGraph')
  await page.waitForTimeout(120)
  if (!(await page.locator('[data-analysis]').count())) {
    if (!(await page.locator('.folder[data-kind]').count())) await page.click('[data-layer="kg"] .chev')
    await page.click('.folder[data-kind="observation"]')
    await page.waitForTimeout(120)
  }
  await page.click('[data-analysis="obs-lipids-2006"]')
  await page.click('#npActs button')
  if (await page.locator('body.graph-open').count()) await page.click('#graphBack')
  await waitMain('obs-lipids-2006').catch(() => {})
  const got = await centre()
  const row = await page.evaluate(() => {
    const el = [...document.querySelectorAll('#stateRows .srow')].find((x) => x.classList.contains('on'))
    return el ? el.dataset.record : null
  })
  const ruler = await page.textContent('#tlDate')
  const ok = got.record === 'obs-lipids-2006' && got.view === 'analysis' &&
    /lipid/i.test(got.text) && row === 'obs-lipids-2006' && /2006-04-18/.test(ruler || '')
  console.log(`sequence from ${origin}: ${ok ? 'ok' : 'WRONG'} (record ${got.record}, view ${got.view}, ` +
    `row ${row}, ruler ${ruler})`)
  await page.screenshot({ path: `docs/img/issue4-from-${origin.startsWith('prog') ? 'prediction' : 'document'}.jpg`,
    type: 'jpeg', quality: 82 })
  if (!ok) failures.push({ step: 'sequence', origin, record: got.record, view: got.view, row, ruler })
}

/* 3. the canvas: four kinds, clicked where the page's own camera projects them */
await page.click('#openGraph')
await page.waitForTimeout(200)
if (await page.locator('#layer3d').getAttribute('aria-pressed') !== 'true') {
  await page.click('#layer3d')
  await page.waitForTimeout(300)
  const yes = page.locator('#layerYes')
  if (await yes.isVisible().catch(() => false)) await yes.click()
}
await page.waitForFunction(() => {
  const b = document.getElementById('boot')
  return !b || b.hidden
}, { timeout: 180_000 }).catch(() => {})
await page.waitForTimeout(1200)
/* an edge line is a hit target too, and a click meant for a sphere can land on one. A reader would
   narrow the map the same way: the Edges section has an eye per kind. Turn them all off first. */
const edgeRows = page.locator('#legend .row[data-edge]')
for (let i = 0, n = await edgeRows.count(); i < n; i++) {
  const row = edgeRows.nth(i)
  if (!(await row.evaluate((el) => el.classList.contains('out')))) await row.locator('.eye').click()
}
await page.waitForTimeout(200)
/* the graph opens on a close camera and resets it when reopened: before every click, zoom out with
   the wheel until that node is actually on screen, the way a reader would. */
const project = (id) => page.evaluate((want) => window.__nodeScreen(want), id)
/* the camera eases for 1.2 s after the view opens; a click aimed at where a node *was* hits nothing.
   Sample twice until the projection stops moving, then hand back that point. */
const bringOnScreen = async (id) => {
  for (let i = 0; i < 16; i++) {
    let at = await project(id)
    await page.waitForTimeout(140)
    const again = await project(id)
    if (again && at && Math.hypot(again[0] - at[0], again[1] - at[1]) <= 1 &&
        at[0] > 40 && at[0] < 1240 && at[1] > 140 && at[1] < 560) return at
    if (!again || at[1] < 140) {
      await page.mouse.move(720, 450)
      await page.mouse.wheel(0, 240)
    }
    await page.waitForTimeout(200)
  }
  return project(id)
}
for (const kind of ['document', 'prognosis', 'condition', 'observation']) {
  const node = nodes.find((n) => n.kind === kind)
  if (!node) continue
  if (!(await page.locator('body.graph-open').count())) {
    await page.evaluate(() => __openGraph())
    await page.waitForTimeout(1500)    // the camera eases in for 1.2 s; a projection taken mid-move is wrong
  }
  /* a sphere is a few pixels wide and the camera can still be easing: project, click, and if the
     selection is not the node, project again and try a small step away. */
  let sel = null
  let at = null
  const steps = [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6], [12, 12], [-12, 12], [0, 0]]
  for (const [dx, dy] of steps) {
    at = await bringOnScreen(node.id)
    if (!at) break
    await page.mouse.click(at[0] + dx, at[1] + dy)
    await page.waitForTimeout(200)
    sel = await page.evaluate(() => window.__graph().sel)
    if (sel === `kg:${node.id}`) break
  }
  if (!at) { failures.push({ step: 'canvas', kind, why: 'no projection' }); continue }
  if (sel !== `kg:${node.id}`) {
    failures.push({ step: 'canvas', kind, id: node.id, why: 'click did not select the node', sel, at })
    continue
  }
  const action = page.locator('#npActs button')
  const visible = await action.first().isVisible().catch(() => false)
  if (!visible) {
    failures.push({ step: 'canvas', kind, id: node.id, why: 'no visible node action', sel, at })
    continue
  }
  await action.first().click()
  await page.waitForTimeout(250)
  const got = await centre()
  if (got.record !== node.id || !got.text) {
    failures.push({ step: 'canvas', kind, expected: node.id, ...got, head: got.text.slice(0, 40) })
  } else {
    console.log(`canvas pick ${kind}: ${node.id} -> ${got.view}`)
  }
  if (await page.locator('body.graph-open').count()) await page.click('#graphBack')
}

/* 4. the columns, at two widths, before and after a resize */
await page.setViewportSize({ width: 1440, height: 900 })
await page.waitForTimeout(200)
const wide = await page.evaluate(() => ({
  left: document.getElementById('leftCol').style.width,
  rows: document.querySelectorAll('#stateRows .srow').length,
  state: getComputedStyle(document.getElementById('state')).display,
}))
await page.setViewportSize({ width: 900, height: 800 })
await page.waitForTimeout(300)
const narrow = await page.evaluate(() => ({
  left: document.getElementById('leftCol').style.width,
  state: getComputedStyle(document.getElementById('state')).display,
}))
await page.setViewportSize({ width: 1440, height: 900 })
await page.waitForTimeout(300)
const back = await page.evaluate(() => document.getElementById('leftCol').style.width)
console.log('columns:', { wide, narrow, back })

if (errors.length) console.log('page errors:', errors.slice(0, 5))
if (failures.length) {
  console.log(`FAILURES: ${failures.length}`)
  console.log(JSON.stringify(failures.slice(0, 8), null, 2))
  process.exitCode = 1
} else {
  console.log('all acceptance checks passed')
}
await browser.close()
