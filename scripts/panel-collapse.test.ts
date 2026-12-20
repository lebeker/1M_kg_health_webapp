import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/* The left column is one element with two lifetimes: the dashboard's records list, and the graph
   page's layer tree. The graph folds its own column with a class on that element — and that class
   used to outlive the graph. Pressing back then hid the records list (`#state` -> display:none)
   while layoutColumns() handed the dashboard its 236px, and the reader got an empty column with no
   header, no rows and no rail. Two rules keep the fold inside the graph page: the stylesheet only
   honours it under body.graph-open, and setGraphView() re-derives the class on the way in and out. */

const PAGE = readFileSync(join(import.meta.dir, '..', 'body', 'index.html'), 'utf8')
const LINES = PAGE.split('\n')

function selectorsMentioning(fragment: string): string[] {
  // every rule in the sheet whose selector list carries the fragment; braces in this sheet are
  // never nested inside a selector, so a line-level read is exact enough to guard a contract
  return LINES.filter((line) => line.includes(fragment) && line.includes('{')).map((line) => line.trim())
}

describe('the left column folds only inside the graph page', () => {
  test('every #leftCol.collapsed rule is qualified by body.graph-open', () => {
    const rules = selectorsMentioning('#leftCol.collapsed')
    expect(rules.length).toBeGreaterThan(0)
    for (const rule of rules) expect(rule).toContain('body.graph-open')
  })

  test('no other selector hides #state on its own', () => {
    const hiding = LINES.filter(
      (line) => line.includes('#state') && line.includes('display:none') && line.includes('{')
    ).map((line) => line.trim())
    for (const rule of hiding) {
      // the records list may be hidden by the graph page, or by the dashboard's own rail — never
      // by a bare class that some other view can leave behind
      expect(rule.includes('body.graph-open') || rule.includes('body.left-collapsed')).toBe(true)
    }
  })

  test('setGraphView re-derives the class from the view it is in, and re-lays the columns', () => {
    const start = PAGE.indexOf('function setGraphView(')
    expect(start).toBeGreaterThan(-1)
    const body = PAGE.slice(start, PAGE.indexOf('\ndocument.getElementById("openGraph")', start))
    expect(body).toContain('classList.toggle("collapsed", state.graph && state.collapsed)')
    expect(body).toContain('layoutColumns()')
  })

  test('the dashboard collapse is a different control and still reaches a rail', () => {
    expect(PAGE).toContain('body.left-collapsed  { --leftw: var(--railw); }')
    expect(PAGE).toContain('document.getElementById("collapseLeft").onclick')
    expect(PAGE).toContain('document.getElementById("expandLeft").onclick')
  })
})
