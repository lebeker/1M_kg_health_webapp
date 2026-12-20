import { describe, expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

/**
 * SCRUM-78 — the Medical Card answers "what does a doctor read before the visit", and the answer is
 * fixed by a standard, not by taste.
 *
 * Two halves are pinned here, as in `main-view.test.ts`:
 *   1. `body/lib/card-view.js` — the pack the document selects, the section order and required list,
 *      which node kind lands in which section, what a gap is, and the flat-text download;
 *   2. `body/index.html` + `scripts/build-demo.ts` — that the card is drawn in the centre column
 *      from the header control, that the packs travel with the page as data, and that the card
 *      carries no input at all.
 *
 * The dynamic half (the built page, a screenshot of each state) is the acceptance evidence on the
 * card; these checks fail when the code stops expressing the rule, which is what a unit gate is for.
 */

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

type Field = { label: string; value: string }
type Row = { id: string; label: string; code: string; date: string; fields: Field[]; detail: string; linkId: string; href: string }
type Section = { id: string; title: string; required: boolean; rows: Row[]; empty: boolean }
type Card = {
  pack: { id: string; name: string; basis: string }
  region: string
  regionKnown: boolean
  regionLine: string
  who: string
  asOf: string
  dateFormat: string
  sections: Section[]
  gaps: string[]
}
type CardView = {
  build: (input: { meta?: Record<string, unknown>; nodes?: Node[]; packs?: Pack[]; today?: string }) => Card
  toText: (card: Card) => string
  packFor: (packs: Pack[], region: unknown) => Pack
  regionLine: (region: unknown, pack: Pack) => string
  formatDate: (iso: string, pattern: string) => string
  titles: Record<string, string>
  vitalPanels: string[]
}
type Conventional = { unit: string; to: string; factor: number }
type Pack = { id: string; name: string; basis: string; order: string[]; required: string[]; date: string; units: string; conventional?: Record<string, Conventional | number | null> }
type Node = Record<string, unknown>

const sandbox: { CardView?: CardView } = {}
vm.createContext(sandbox)
vm.runInContext(read('body/lib/card-view.js'), sandbox)
const CV = sandbox.CardView as CardView

const PACKS = ['eu', 'ips', 'us'].map((id) => JSON.parse(read(`card-profiles/${id}.json`)) as Pack)
const DEMO = JSON.parse(read('kg_demo.json')) as { meta: Record<string, unknown>; nodes: Node[] }
const PAGE = read('body/index.html')
const TODAY = '2026-12-02'

const build = (region?: string, nodes: Node[] = DEMO.nodes, packs: Pack[] = PACKS) => {
  const profile = { ...(DEMO.meta.profile as Record<string, unknown>) }
  if (region === undefined) delete profile.region
  else profile.region = region
  return CV.build({ meta: { ...DEMO.meta, profile }, nodes, packs, today: TODAY })
}
const section = (card: Card, id: string) => card.sections.find((s) => s.id === id) as Section
const field = (row: Row, label: string) => row.fields.find((f) => f.label === label) as Field

describe('the pack the document names, and the one it does not', () => {
  test('no region: IPS is assumed, and the header says exactly that', () => {
    const card = build()
    expect(card.pack.id).toBe('ips')
    expect(card.region).toBe('')
    expect(card.regionLine).toBe('region not recorded — IPS assumed')
  })

  test('the pack is never picked silently: a named region renders its pack and is named', () => {
    const card = build('us')
    expect(card.pack.id).toBe('us')
    expect(card.regionLine).toContain('us')
    expect(card.regionLine).not.toContain('assumed')
  })

  test("a region with no pack falls back to IPS and still says what it did not get", () => {
    const card = build('mars')
    expect(card.pack.id).toBe('ips')
    expect(card.regionKnown).toBe(false)
    expect(card.regionLine).toBe('region: mars — no pack for it, IPS assumed')
  })

  test('the order and the required list are the pack’s, section for section', () => {
    for (const pack of PACKS) {
      const card = build(pack.id)
      expect(card.sections.map((s) => s.id)).toEqual(pack.order)
      expect(card.sections.filter((s) => s.required).map((s) => s.id).sort()).toEqual([...pack.required].sort())
      for (const s of card.sections) expect(s.title).toBe(CV.titles[s.id])
    }
  })

  test('the pack’s dates are the pack’s: ISO, or MM/DD/YYYY for the US pack', () => {
    expect(CV.formatDate('2012-04-02', 'YYYY-MM-DD')).toBe('2012-04-02')
    expect(CV.formatDate('2012-04-02', 'MM/DD/YYYY')).toBe('04/02/2012')
    expect(CV.formatDate('2012-04-02', 'DD.MM.YYYY')).toBe('02.04.2012')
    const us = build('us')
    const med = section(us, 'medications').rows.find((r) => r.id === 'med-amlodipine') as Row
    expect(field(med, 'since').value).toBe('04/02/2012')
  })
})

describe('the sections, from the document as it stands', () => {
  test('allergies, medications, problems, immunizations, procedures, devices are populated', () => {
    const card = build()
    for (const id of ['allergies', 'medications', 'problems', 'immunizations', 'procedures', 'devices']) {
      expect(section(card, id).empty, id).toBe(false)
    }
    expect(section(card, 'allergies').rows.map((r) => r.id)).toEqual(['allergy-penicillin'])
    expect(section(card, 'immunizations').rows.length).toBe(3)
    expect(section(card, 'devices').rows.map((r) => r.id)).toEqual(['dev-hearing-aid-2019'])
  })

  test('social history cannot be filled by this record and is drawn empty, not dropped', () => {
    const social = section(build(), 'social')
    expect(social.empty).toBe(true)
    expect(social.required).toBe(false)
    expect(build().gaps).toContain('Social history: smoking, alcohol and occupation are not recorded')
  })

  test('a medication carries its dose and its since-date; a missing dose says so', () => {
    const rows = section(build(), 'medications').rows
    const amlodipine = rows.find((r) => r.id === 'med-amlodipine') as Row
    expect(field(amlodipine, 'dose').value).toBe('5 mg')
    expect(field(amlodipine, 'since').value).toBe('2012-04-02')
    const stopped = rows.find((r) => r.id === 'med-ramipril') as Row
    expect(field(stopped, 'status').value).toBe('stopped')
    expect(field(stopped, 'stopped').value).toBe('2019-08-20')

    const noDose: Node[] = [{ id: 'med-x', kind: 'medication', label: 'Something, once daily', when: { from: '2020-01-01' }, status: 'active', confirmed: true }]
    const bare = section(build(undefined, noDose), 'medications').rows[0] as Row
    expect(field(bare, 'dose').value).toBe('')
    expect(build(undefined, noDose).gaps.join(' | ')).toContain('dose not recorded')
  })

  test('the problem list puts active conditions first and prints the ICD code beside the name', () => {
    const card = build()
    const rows = section(card, 'problems').rows
    /* counted from the document, not from a number that was true the day the card was written:
       the hearing loss arrived after this test, and a hard 5 turned a new record into a red test */
    const conditions = DEMO.nodes.filter((n) => n.kind === 'condition')
    expect(rows.length).toBe(conditions.length)
    expect(rows.filter((r) => r.code).length).toBe(conditions.filter((n) => n.code).length)
    // a condition with no code says so on the card, in the code's own place, and in the gaps
    const bare = rows.find((r) => !r.code) as Row
    expect(field(bare, 'code').value).toBe('')
    expect(card.gaps.join(' | ')).toContain('code not recorded')
    const nodes: Node[] = [
      { id: 'c-old', kind: 'condition', label: 'Old, resolved', code: 'Z00', status: 'resolved', when: { from: '2001-01-01', to: '2002-01-01' }, confirmed: true },
      { id: 'c-now', kind: 'condition', label: 'Active now', code: 'I10', status: 'active', when: { from: '2010-01-01' }, confirmed: true }
    ]
    const ordered = section(build(undefined, nodes), 'problems').rows.map((r) => r.id)
    expect(ordered).toEqual(['c-now', 'c-old'])
  })

  test('a diagnostic result is the latest reading against its own range, and vitals are their own section', () => {
    const results = section(build(), 'results').rows
    const ldl = results.find((r) => r.label === 'LDL cholesterol') as Row
    expect(ldl, 'LDL is a result').toBeDefined()
    expect(field(ldl, 'reference').value).toContain('0 – 3')
    expect(field(ldl, 'readings').value).toBe('5')
    expect(ldl.date).toBe('2026-10-21')          // the newest LDL, not the oldest
    const vitals = section(build(), 'vitals').rows.map((r) => r.label).sort()
    expect(vitals).toEqual(['Diastolic', 'Pulse', 'Systolic'])
    // a marker is in exactly one of the two sections
    const overlap = results.filter((r) => vitals.includes(r.label))
    expect(overlap).toEqual([])
  })

  test('a device carries the datasheet address and the day its limits began', () => {
    const device = section(build(), 'devices').rows[0] as Row
    expect(device.href).toContain('datasheet')
    expect(field(device, 'since').value).toBe('2019-06-03')
    expect(device.detail.toLowerCase()).toContain('limits')
  })

  test('every row that opens a record names it; the rest are text', () => {
    const card = build()
    const linked = card.sections.flatMap((s) => s.rows).filter((r) => r.linkId)
    expect(linked.length).toBeGreaterThan(10)
    expect(linked.every((r) => DEMO.nodes.some((n) => n.id === r.linkId))).toBe(true)
  })

  test('the US pack prints a conventional unit beside the recorded one and says which is which', () => {
    const us = section(build('us'), 'results').rows.find((r) => r.label === 'Total cholesterol') as Row
    expect(field(us, 'latest').value).toContain('mmol/L')
    const conventional = us.fields.find((f) => f.label === 'conventional') as Field
    expect(conventional.value).toMatch(/mg\/dL$/)
    // the IPS pack does not ask for a conversion, so there is nothing to print
    const ips = section(build(), 'results').rows.find((r) => r.label === 'Total cholesterol') as Row
    expect(ips.fields.some((f) => f.label === 'conventional')).toBe(false)
  })

  /* The factor belongs to the substance: one number for the pair "mmol/L>mg/dL" printed a fasting
     glucose of 8.4 as 324.8 mg/dL (cholesterol's factor) and triglycerides of 2.0 as 77.3. Each
     marker is checked against the number its own substance converts by, computed here from the
     recorded value so the test states the arithmetic rather than repeating the pack. */
  const CONVENTIONAL_CASES: Array<{ label: string; section: string; factor: number }> = [
    { label: 'Fasting glucose', section: 'results', factor: 18.0182 },
    { label: 'Total cholesterol', section: 'results', factor: 38.67 },
    { label: 'LDL cholesterol', section: 'results', factor: 38.67 },
    { label: 'HDL cholesterol', section: 'results', factor: 38.67 },
    { label: 'Triglycerides', section: 'results', factor: 88.57 },
    { label: 'Creatinine', section: 'results', factor: 0.011312 },
    { label: 'Haemoglobin', section: 'results', factor: 0.1 }
  ]
  for (const c of CONVENTIONAL_CASES) {
    test(`the US pack converts ${c.label} at its own factor, not at another marker's`, () => {
      const rows = section(build('us'), c.section).rows
      const row = rows.find((r) => r.label === c.label) as Row
      expect(row, `${c.label} is on the card`).toBeTruthy()
      const recorded = Number(String(field(row, 'latest').value).split(' ')[0])
      const conventional = row.fields.find((f) => f.label === 'conventional') as Field
      expect(conventional, `${c.label} carries a conventional field`).toBeTruthy()
      const expected = Math.round(recorded * c.factor * 10) / 10
      expect(conventional.value).toBe(`${expected} ${c.label === 'Haemoglobin' ? 'g/dL' : 'mg/dL'}`)
    })
  }
  test('a marker the pack has no substance for prints no conventional number', () => {
    const alt = section(build('us'), 'results').rows.find((r) => r.label === 'ALT') as Row || null
    if (alt) expect(alt.fields.some((f) => f.label === 'conventional')).toBe(false)
    // and the marker that started the defect is the one that must not repeat it
    const glucose = section(build('us'), 'results').rows.find((r) => r.label === 'Fasting glucose') as Row
    expect(field(glucose, 'conventional').value).not.toContain('324.8')
  })
})

describe('the gaps are the finding', () => {
  test('an empty required section is drawn, named, and listed', () => {
    const card = CV.build({ meta: { profile: { sex: 'male', year_of_birth: 1961 } }, nodes: [], packs: PACKS, today: TODAY })
    for (const s of card.sections) expect(s.empty).toBe(true)
    expect(card.gaps).toContain('Allergies and intolerances: not recorded')
    expect(card.gaps).toContain('Social history: smoking, alcohol and occupation are not recorded')
  })

  test('a row field the document cannot fill is a gap with the section and the row in it', () => {
    const gaps = build().gaps
    expect(gaps.some((g) => g.startsWith('Medication summary · ') && g.includes('started by not recorded'))).toBe(true)
  })
})

describe('the download is the same card as flat text', () => {
  const text = CV.toText(build())

  test('it names its own format', () => {
    expect(text.split('\n')[2]).toContain('Format: Markdown')
  })

  test('every section title the pack names is in it, the empty ones included', () => {
    const card = build()
    for (const s of card.sections) expect(text).toContain('## ' + s.title)
    expect(text).toContain('Social history')
    expect(text).toContain('not recorded')
  })

  test('links are their addresses: no controls, no markup that needs a viewer', () => {
    expect(text).toContain('https://example.org/datasheets/8ch-bte-hearing-aid')
    expect(text).not.toMatch(/<(a|button|input|script)\b/)
    expect(text).not.toContain('onclick')
  })

  test('the missing list is the last block, under MISSING', () => {
    const tail = text.slice(text.lastIndexOf('\nMISSING\n'))
    expect(tail.startsWith('\nMISSING\n')).toBe(true)
    expect(tail).toContain('Social history: smoking, alcohol and occupation are not recorded')
    const after = text.split('\nMISSING\n')[1] ?? ''
    expect(after).not.toContain('## ')            // nothing follows the gaps
  })

  test('no prognosis, no forecast: a doctor reads findings, not the machine’s opinion', () => {
    expect(text).not.toMatch(/prognos|forecast/i)
    // and none of the page's projection vocabulary rode along in a row's prose
    expect(text.toLowerCase()).not.toContain('life expectancy')
  })
})

describe('the page draws it in the centre column (the built page, not the source)', () => {
  test('the notepad opens the card: it is a view, not a modal and not a download-only button', () => {
    expect(PAGE).toContain('id="summaryBtn"')
    expect(PAGE).toContain('document.getElementById("summaryBtn").onclick = () => setCardView(!state.card);')
    expect(PAGE).toContain('function setCardView(open) {')
    expect(PAGE).not.toContain('aria-modal="true"')
  })

  test('the card is a pane of the same centre column, beside the record and the profile', () => {
    expect(PAGE).toContain('id="cardBody"')
    expect(PAGE).toContain('if (state.card) {')
    expect(PAGE).toContain('box.dataset.view = "card"')
    expect(PAGE).toContain('<script src="lib/card-view.js"></script>')
  })

  test('a click on a linked row hands the reader to that record, through the one navigation', () => {
    /* ISSUE_4 A: the card's links, the linked-items list and the graph's button all ask the same
       question, so they all go through `openNodeRecord` — a document or a prognosis reached from
       the card lands on its page instead of an empty date */
    expect(PAGE).toContain('function openCardRecord(id) {')
    expect(PAGE).toContain('openNodeRecord(id);')
    expect(PAGE).toContain('if (state.card) setCardView(false);')
  })

  test('the download sits in the centre header and produces the card’s own text', () => {
    const header = PAGE.slice(PAGE.indexOf('<section id="main"'), PAGE.indexOf('<div class="mbody" id="mainBody">'))
    expect(header).toContain('id="cardDownload"')
    expect(header).toContain('id="cardBack"')
    expect(PAGE).toContain('function downloadCard() {')
    expect(PAGE).toContain('CardView.toText(CARD_MODEL || cardModel())')
    expect(PAGE).toContain('a.download = "medical-card-"')
  })

  test('the card carries no input: reading it is the whole interaction', () => {
    const start = PAGE.indexOf('function renderCard()')
    const end = PAGE.indexOf('/* the card as flat text')
    const renderer = PAGE.slice(start, end)
    expect(start).toBeGreaterThan(-1)
    expect(renderer).not.toContain('createElement("input"')
    expect(renderer).not.toContain('<input')
    expect(renderer).not.toContain('contenteditable')
    expect(PAGE).toContain('inputs: box.querySelectorAll("input, textarea, select").length')
  })

  test('the packs travel with the page as data, inlined by the build', () => {
    expect(PAGE).toContain('<script id="kg-card-packs" type="application/json">__KG_CARD_PACKS__</script>')
    expect(PAGE).toContain('function cardPacks() {')
    expect(read('scripts/build-demo.ts')).toContain('export function loadCardPacks(')
  })

  test('the page still writes nothing, and the card is not a store', () => {
    expect(PAGE).not.toContain('localStorage.setItem')
    expect(PAGE).not.toContain('sessionStorage')
  })
})
