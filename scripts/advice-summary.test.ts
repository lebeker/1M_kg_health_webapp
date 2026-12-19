import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

/**
 * ISSUE_2 — the generated summary and the right panel read the same advice.
 *
 * The defect: the centre column said "nothing was planned in this period" while the panel beside
 * it listed nine recommendations, because the panel followed the document's `advised` edges and
 * the summary counted only `prediction` and `decision` nodes. These tests are case-backed: they
 * run the real `kg_demo.json` through both modules and hold them to the same answer, then pin the
 * evidence wording the issue demands — a start after the advice, a prior result that is not
 * follow-up, and an absence said as absence.
 */

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

type Node = Record<string, any>
type Edge = Record<string, any>
type AdviceRow = { id: string; label: string; advisedOn: string; by: string; evidence: string; text: string }
type Summary = { generated: boolean; period: string; planned: string[]; done: string[]; held: string[]; dropped: string[]; advised: AdviceRow[]; unassessed: boolean; note: string }
type MainView = { summaryOf: (row: any, node: any, ctx: any) => Summary }
type RightPanel = { adviceAt: (nodes: Node[], edges: Edge[], asOf: string, byId: (id: unknown) => Node | null) => Record<string, { advisedOn: string; label: string }> }

const sandbox: { MainView?: MainView; RightPanel?: RightPanel } = {}
vm.createContext(sandbox)
vm.runInContext(read('body/lib/advice.js'), sandbox)
vm.runInContext(read('body/lib/main-view.js'), sandbox)
vm.runInContext(read('body/lib/right-panel.js'), sandbox)
const MV = sandbox.MainView as MainView
const RP = sandbox.RightPanel as RightPanel

const DOC = JSON.parse(read('kg_demo.json')) as { meta: Record<string, unknown>; nodes: Node[]; edges: Edge[] }
const NODES = DOC.nodes
const EDGES = DOC.edges
const byId = (id: unknown) => NODES.find((n) => String(n.id) === String(id)) || null
const today = (date: string) => ({ nodes: NODES, edges: EDGES, byId, today: date })
const todayRow = (date: string) => ({ id: 'today', kind: 'today', date, title: 'today summary', note: '', stored: false })
const annualRow = (year: number) => ({ id: `annual:${year}`, kind: 'summary', date: `${year + 1}-01-01`, title: 'annual summary', note: '', stored: false })

const dateOf = (n: Node | null) => {
  if (!n) return ''
  const w = n.when
  const raw = w && typeof w === 'object' ? w.from : w || n.date
  return String(raw || '').slice(0, 10)
}

describe('the summary and the panel agree about advice', () => {
  test('today carries the same targets the panel lists, and they are the document’s advised edges', () => {
    const panel = RP.adviceAt(NODES, EDGES, '2026-12-19', byId)
    const summary = MV.summaryOf(todayRow('2026-12-19'), null, today('2026-12-19'))
    const fromEdges = EDGES.filter((e) => e.label === 'advised' || e.label === 'recommended')
      .map((e) => String(e.to))
    expect(Object.keys(panel).sort()).toEqual([...new Set(fromEdges)].sort())
    expect(summary.advised.map((a) => a.id).sort()).toEqual(Object.keys(panel).sort())
    expect(summary.advised.length).toBe(9)
    // and the summary no longer claims nothing was planned while it lists nine recommendations
    expect(summary.planned.some((line) => line.startsWith('advised '))).toBe(true)
  })

  test('every advice row carries the date it was issued and the record it came from', () => {
    const summary = MV.summaryOf(todayRow('2026-12-19'), null, today('2026-12-19'))
    for (const row of summary.advised) {
      const edge = EDGES.find((e) => String(e.to) === row.id && (e.label === 'advised' || e.label === 'recommended'))
      expect(edge, `${row.id} has an advice edge`).toBeTruthy()
      expect(row.advisedOn).toBe(dateOf(byId((edge as Edge).from)))
      expect(row.text).toContain(row.advisedOn)
    }
  })
})

describe('evidence is dated, and never a claim the document cannot support', () => {
  test('metformin is advised on 8 April 2021; its 15 April start appears only once the cutoff reaches it', () => {
    const early = MV.summaryOf(todayRow('2021-04-10'), null, today('2021-04-10'))
    const before = early.advised.find((a) => a.id === 'med-metformin') as AdviceRow
    expect(before.advisedOn).toBe('2021-04-08')
    expect(before.text).not.toContain('2021-04-15')
    expect(before.evidence).toBe('no later evidence recorded')

    const later = MV.summaryOf(todayRow('2021-04-16'), null, today('2021-04-16'))
    const after = later.advised.find((a) => a.id === 'med-metformin') as AdviceRow
    expect(after.text).toContain('2021-04-15')
    expect(after.evidence).toContain('after the advice')
  })

  test('the 2026-11-19 visit points at lipids from 2026-10-21 and eGFR from 2026-11-12, and neither is follow-up', () => {
    const summary = MV.summaryOf(todayRow('2026-12-19'), null, today('2026-12-19'))
    const lipids = summary.advised.find((a) => a.id === 'obs-lipids-2026') as AdviceRow
    const egfr = summary.advised.find((a) => a.id === 'obs-egfr-2026') as AdviceRow
    expect(lipids.advisedOn).toBe('2026-11-19')
    expect(lipids.text).toContain('2026-10-21')
    expect(lipids.evidence).toContain('not follow-up')
    expect(egfr.advisedOn).toBe('2026-11-19')
    expect(egfr.text).toContain('2026-11-12')
    expect(egfr.evidence).toContain('not follow-up')
  })

  test('no row claims adherence, completion or failure — those need a judgement nobody recorded', () => {
    const summary = MV.summaryOf(todayRow('2026-12-19'), null, today('2026-12-19'))
    for (const row of summary.advised) {
      expect(row.text.toLowerCase()).not.toContain('adhered')
      expect(row.text.toLowerCase()).not.toContain('followed')
      expect(row.text.toLowerCase()).not.toContain('failed')
      expect(row.text.toLowerCase()).not.toContain('not taken')
    }
  })

  test('the 2024 annual summary keeps the February empagliflozin advice and nothing from 2026', () => {
    const summary = MV.summaryOf(annualRow(2024), null, today('2026-12-19'))
    expect(summary.advised.map((a) => a.id)).toEqual(['med-empagliflozin'])
    expect(summary.advised[0].advisedOn).toBe('2024-02-13')
    expect(summary.advised.every((a) => a.advisedOn.startsWith('2024'))).toBe(true)
  })

  test('held and dropped are unassessed on a generated summary, and the empty state says so once', () => {
    const summary = MV.summaryOf(todayRow('2026-12-19'), null, today('2026-12-19'))
    expect(summary.unassessed).toBe(true)
    expect(summary.held).toEqual([])
    expect(summary.dropped).toEqual([])
    expect(summary.note).toContain('nobody has said what held')
  })
})
