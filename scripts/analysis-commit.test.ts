import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

/**
 * ISSUE_4, the third defect — Back shows the page you came from, not the analysis you chose.
 *
 * The two earlier defects were the graph's own action and the folded column. This one is a state
 * conflict the direct sweep cannot see: a document or a prediction opened by its own link stores
 * its id in `state.nodeOpen`; the Analyses menu wrote `state.date` in its own handler and left
 * `state.nodeOpen` standing; `renderMain` reads `state.nodeOpen` first, so the graph's Back
 * restored the old page. The dates matched, so a date-only assertion passed — the record was wrong.
 *
 * The check is a real page under a real DOM: `scripts/probe-analysis-commit.mjs` boots
 * `dist/demo.html` in jsdom (a devDependency; jsdom does not run under Bun, so the probe is
 * executed by node) and presses the visible controls in order, without a reload between steps.
 * This test is the suite's handle on it: it fails when the handler stops routing through the one
 * date-selection path, and when the built page lands anywhere but the record that was asked for.
 */

const template = readFileSync(new URL('../body/index.html', import.meta.url), 'utf8')

describe('committing an analysis makes it the page, even when another page is open', () => {
  test('the handler routes through selectDate, the one path that clears the open page', () => {
    // the structural half: `selectDate` sets the date and the record together and nulls
    // `state.nodeOpen`; any handler that writes `state.date` itself can leave the old page behind
    const menu = template.slice(template.indexOf('function selectAnalysis'))
    const action = menu.slice(menu.indexOf('point the ruler at this date'), menu.indexOf('open the document'))
    expect(action).toContain('selectDate(a.at, a.id)')
    expect(action).not.toMatch(/state\.date\s*=/)
    expect(action).not.toMatch(/paintFade|buildTimeline|refreshPick/)

    const selectDate = template.slice(template.indexOf('function selectDate'))
    const body = selectDate.slice(0, selectDate.indexOf('\n}'))
    expect(body).toContain('state.nodeOpen = null')
    expect(body).toContain('state.date = iso(d)')
  })

  test('the built page lands on the analysis from a document, from a prediction, and from a row', () => {
    // node, not `process.execPath`: under bun that is bun, and jsdom cannot boot in bun's DOM
    const run = spawnSync('node', ['scripts/probe-analysis-commit.mjs'], {
      cwd: new URL('..', import.meta.url).pathname,
      encoding: 'utf8',
      timeout: 120_000,
    })
    const output = `${run.stdout ?? ''}${run.stderr ?? ''}`
    // a missing artifact is a skipped build, not a passing test
    expect(output).not.toContain('ENOENT')
    expect(output).toContain('every sequence landed on the record it asked for')
    expect(run.status).toBe(0)
  }, 150_000)
})
