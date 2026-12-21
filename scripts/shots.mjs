#!/usr/bin/env node
/**
 * The pictures on the product page are of this app, taken from this build.
 *
 * `node scripts/shots.mjs` opens `dist/demo.html` in the installed Chrome, drives the page the way a
 * reader does — open the graph, agree to the 3D layer, open the card — and writes the five images
 * the landing page carries. It is not part of `bun run verify`: a screenshot is a claim about how the
 * page looked when it was taken, and only a look can keep it true. It is part of the delivery loop:
 * after a change that moves the surface, take the pictures again (docs/DELIVERY-LOOP.md).
 *
 * Output: docs/img/{app,graph,forecast,card,timeline}.jpg
 * Needs: Google Chrome, playwright-core (a devDependency).
 */
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const ROOT = new URL('../', import.meta.url).pathname
const OUT = ROOT + 'docs/img'
mkdirSync(OUT, { recursive: true })

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--allow-file-access-from-files', '--use-gl=angle', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })

const shot = async (name, target) => {
  const file = `${OUT}/${name}.jpg`
  if (target) await target.screenshot({ path: file, type: 'jpeg', quality: 86 })
  else await page.screenshot({ path: file, type: 'jpeg', quality: 86 })
  console.log(file)
}

await page.goto('file://' + ROOT + 'dist/demo.html')
await page.waitForSelector('#stateRows .srow', { timeout: 30_000 })
await page.waitForTimeout(800)

/* the app on today: ruler, records, record, forecast — the whole surface in one frame */
await shot('app')

/* the timeline strip alone: every record on one line, predictions off the right end */
await shot('timeline', page.locator('#tl'))

/* the graph: the body, the organs, the records on it. The 3D layer asks first — a reader answers */
await page.click('#openGraph')
await page.waitForTimeout(300)
if (await page.locator('#layer3d').isVisible()) {
  await page.click('#layer3d')
  await page.waitForTimeout(300)
  const yes = page.locator('#layerYes')
  if (await yes.isVisible().catch(() => false)) await yes.click()
}
// the models arrive from the page itself; the boot bar says when
await page.waitForFunction(() => {
  const b = document.getElementById('boot')
  return !b || b.hidden
}, { timeout: 120_000 }).catch(() => {})
await page.waitForTimeout(1500)
// open the records tree so the shot shows what the document carries, not just the body
const kgChev = page.locator('[data-layer="kg"] .chev').first()
if (await kgChev.count()) await kgChev.click()
await page.waitForTimeout(800)
await shot('graph')

/* the forecast panel: the number, the curve, the levers */
await page.click('#graphBack')
await page.waitForTimeout(500)
/* the panel is an accordion: one section wide at a time. The levers are the picture worth taking,
   so widen "what moves it" before the shot. */
const moves = page.locator('#rightBody h3', { hasText: 'WHAT MOVES IT' }).first()
if (await moves.count()) await moves.click()
await page.waitForTimeout(600)
await shot('forecast', page.locator('#rightCol'))

/* the card: the same record as one page for a doctor */
await page.click('#summaryBtn')
await page.waitForTimeout(700)
await shot('card')
await page.click('#cardBack')

await browser.close()
