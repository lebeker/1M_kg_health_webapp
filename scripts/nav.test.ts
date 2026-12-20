import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import vm from 'node:vm'

/* ISSUE_4 A, as a test rather than a browser sweep: every node the graph can show must resolve to
   somewhere. The reviewed build sent 25 of 80 to "no record on this date" — every document and
   every prognosis — because the navigation was `selectDate(day, id)` for all of them, and the
   timeline's rows never contain those kinds. `KGNav.destination` is now the single table every door
   uses, and this runs it against the whole case file. */

const ROOT = join(import.meta.dir, '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')

const sandbox: Record<string, unknown> = {}
vm.createContext(sandbox)
vm.runInContext(read('body/lib/state-list.js'), sandbox)
vm.runInContext(read('body/lib/nav.js'), sandbox)

type Row = { id: string; date: string; kind?: string; stored?: boolean }
const StateList = sandbox.StateList as { rows: (n: unknown[], today: string, e: unknown[]) => Row[] }
const Nav = sandbox.KGNav as { destination: (n: unknown, rows: Row[]) => { kind: string; id: string; view?: string; date?: string; why?: string } }

const doc = JSON.parse(read('kg_demo.json')) as { nodes: Array<Record<string, unknown>>; edges: unknown[] }
const ROWS = StateList.rows(doc.nodes, '2026-12-20', doc.edges)

describe('every node in the graph has somewhere to land (ISSUE_4 A)', () => {
  test('the case file is the one the report measured', () => {
    expect(doc.nodes.length).toBe(80)
    const kinds = new Map<string, number>()
    for (const n of doc.nodes) kinds.set(String(n.kind), (kinds.get(String(n.kind)) || 0) + 1)
    expect(kinds.get('document')).toBe(19)
    expect(kinds.get('prognosis')).toBe(6)
    expect(ROWS.length).toBeGreaterThan(0)
  })

  test('80 nodes: 55 rows, 19 documents, 6 predictions, zero dead ends', () => {
    const tally: Record<string, number> = {}
    const dead: Array<[string, string]> = []
    for (const n of doc.nodes) {
      const to = Nav.destination(n, ROWS)
      tally[to.kind + (to.view ? ':' + to.view : '')] = (tally[to.kind + (to.view ? ':' + to.view : '')] || 0) + 1
      if (to.kind === 'none') dead.push([String(n.id), to.why || ''])
      expect(to.id).toBe(String(n.id))
    }
    expect(dead).toEqual([])
    expect(tally['row']).toBe(55)
    expect(tally['page:document']).toBe(19)
    expect(tally['page:prediction']).toBe(6)
  })

  test('every document opens its own page, on its own date; every prognosis its prediction', () => {
    for (const n of doc.nodes) {
      const to = Nav.destination(n, ROWS)
      if (n.kind === 'document') {
        expect(to.view).toBe('document')
        expect(to.date).toBe(String(n.when).slice(0, 10))
      }
      if (n.kind === 'prognosis') {
        expect(to.view).toBe('prediction')
        expect(to.date).toBe(String(n.when).slice(0, 10))
      }
    }
  })

  test('a timeline row keeps the row’s own date, not the node’s', () => {
    // the row is the authority: an annual summary is stamped 01-01 and a stored record may carry a
    // full timestamp, but the destination must be the day the list shows. The synthetic today row
    // has no node behind it, so it is not the subject here.
    const row = ROWS.find(r => doc.nodes.some(n => String(n.id) === r.id))!
    const node = doc.nodes.find(n => String(n.id) === row.id)!
    const to = Nav.destination(node, ROWS)
    expect(to.kind).toBe('row')
    expect(to.date).toBe(row.date)
  })

  test('an unsupported kind does not move the reader, and says why', () => {
    const to = Nav.destination({ id: 'x1', kind: 'widget', when: '2020-01-01' }, ROWS)
    expect(to.kind).toBe('none')
    expect(to.why).toContain('no page of its own')
    expect(to.date).toBe('2020-01-01')
    expect(Nav.destination(null, ROWS).kind).toBe('none')
  })

  test('no destination is “today by default”: a node without a date resolves without inventing one', () => {
    const to = Nav.destination({ id: 'y1', kind: 'document', label: 'undated' }, ROWS)
    expect(to.kind).toBe('page')
    expect(to.date).toBe('')
  })
})
