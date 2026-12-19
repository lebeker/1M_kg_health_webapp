import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

/**
 * ISSUE_1 — a row's effect is the on/off difference of the number the headline prints.
 *
 * The defect: the panel priced a strategy from birth (`lifeExpectancy`) while the headline was
 * conditional on the age already reached, so the two disagreed. A factor with a negative row could
 * still *lower* the forecast when switched off, and the list footer added marginal effects as if
 * they were independent. Both are arithmetic errors; these tests are the engine's own regression.
 */

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

type Group = { id: string; label: string; form: string; delta: number; disabled: boolean }
type Point = { age: number; s: number }
type Result = { available: boolean; years: number; yearsAllOn: number; groups: Group[]; curve: Point[] }
type Prognosis = { evaluate: (nodes: any[], asOf: string, opts: any) => Result }

const sandbox: { Prognosis?: Prognosis } = {}
vm.createContext(sandbox)
vm.runInContext(read('body/lib/prognosis.js'), sandbox)
const P = sandbox.Prognosis as Prognosis

const DOC = JSON.parse(read('kg_demo.json')) as { nodes: any[]; edges: any[] }
const NODES = DOC.nodes
const byId = (id: unknown) => NODES.find((n) => String(n.id) === String(id)) || null
const BIRTH = '1961-05-14'
const AT = '2026-12-19'
const ageAt = (at: string) => (Date.parse(at) - Date.parse(BIRTH)) / (365.25 * 864e5)
const opts = (over: Record<string, unknown> = {}) => ({
  baseline: 76, region: 'UA', sex: 'male', birth: BIRTH, age: ageAt(AT), byId, disabled: {}, ...over
})
const evalAt = (at = AT, over: Record<string, unknown> = {}) =>
  P.evaluate(NODES, at, { ...opts({ age: ageAt(at) }), ...over })

describe('the row and the headline are one measurement', () => {
  test('every row effect equals the on/off difference of the headline, to 1e-6', () => {
    const on = evalAt()
    let worst = 0
    for (const g of on.groups) {
      const off = evalAt(AT, { disabled: { [g.id]: true } })
      worst = Math.max(worst, Math.abs((on.years - off.years) - g.delta))
    }
    expect(worst).toBeLessThan(1e-6)
    expect(on.groups.length).toBe(6)
  })

  test('the kidney reads −2.1 years and the colorectal surveillance +0.3, rounded from raw', () => {
    const on = evalAt()
    const row = (id: string) => on.groups.find((g) => g.id === id) as Group
    expect(row('prog-ckd').delta.toFixed(1)).toBe('-2.1')
    expect(row('prog-colorectal').delta.toFixed(1)).toBe('0.3')
    expect(row('prog-background').delta.toFixed(1)).toBe('-1.6')
  })

  test('the reversal is preserved: switching the surveillance off lowers the number, and the row says so', () => {
    const on = evalAt()
    const off = evalAt(AT, { disabled: { 'prog-colorectal': true } })
    expect(off.years).toBeLessThan(on.years)
    const row = on.groups.find((g) => g.id === 'prog-colorectal') as Group
    expect(row.delta).toBeGreaterThan(0)
    expect(off.years - on.years).toBeCloseTo(-row.delta, 9)
  })

  test('the same page with everything on is the current page when nothing is off', () => {
    const on = evalAt()
    expect(on.yearsAllOn).toBeCloseTo(on.years, 9)
  })

  test('two switched off: the withheld years are one scenario difference, not a sum of rows', () => {
    const allOn = evalAt()
    const twoOff = evalAt(AT, { disabled: { 'prog-ckd': true, 'prog-diabetes': true } })
    expect(allOn.yearsAllOn - twoOff.years).toBeCloseTo(allOn.years - twoOff.years, 9)
    // and that is not the sum of the two rows — the factors interact
    const sum = (allOn.groups.find((g) => g.id === 'prog-ckd') as Group).delta +
                (allOn.groups.find((g) => g.id === 'prog-diabetes') as Group).delta
    expect(Math.abs((allOn.years - twoOff.years) + sum)).toBeGreaterThan(0.01)
  })

  test('a factor that has not started on the date read cannot move that date', () => {
    const early = '2012-03-14'
    const on = evalAt(early)
    const off = evalAt(early, { disabled: { 'prog-diabetes': true } }) // diabetes starts 2021
    expect(on.years - off.years).toBeLessThan(1e-9)
  })

  test('switching back restores the original number, and nothing in the document changed', () => {
    const before = evalAt()
    const off = evalAt(AT, { disabled: { 'prog-hypertension': true } })
    const back = evalAt()
    expect(off.years).not.toBe(before.years)
    expect(back.years).toBe(before.years)
    expect(NODES.filter((n) => n.kind === 'prognosis').length).toBe(6)
  })

  test('with the mixture excluded the surveillance row has no active effect', () => {
    const without = NODES.filter((n) => String(n.id) !== 'prog-colorectal')
    const localById = (id: unknown) => without.find((n) => String(n.id) === String(id)) || null
    const on = P.evaluate(without, AT, { ...opts({ byId: localById }) })
    expect(on.groups.some((g) => g.id === 'prog-colorectal')).toBe(false)
  })

  test('the curve stays a survival curve: bounded, and non-increasing with age', () => {
    const on = evalAt()
    const points = on.curve.filter((p) => p.age >= 50 && p.age <= 100)
    expect(points.length).toBeGreaterThan(40)
    let previous = 1
    for (const p of points) {
      expect(p.s).toBeGreaterThanOrEqual(0)
      expect(p.s).toBeLessThanOrEqual(previous + 1e-12)
      previous = p.s
    }
  })
})
