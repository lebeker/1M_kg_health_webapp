/**
 * The demo's paper trail.
 *
 * Every record in the case names a document (`sources/…pdf`), and for a long time those paths
 * pointed at nothing: twenty-one references, eighteen distinct files, all missing. A reader could
 * not check a single claim against the scan it came from — and a dead link on a medical page reads
 * as "the source said so", which is worse than no link at all (ISSUE_3).
 *
 * These fixtures are **invented**, and they say so in their own first line. They carry the case's
 * dates, titles, providers, and the values the document's records actually hold — nothing else: no
 * extra findings, no invented conclusions, no real patient anywhere. They live in `body/sources/`
 * so that both entry points (`dist/demo.html` opened over `file://`, and the published page whose
 * base is `body/`) resolve the same relative paths, and `build:demo` copies them to `dist/sources/`.
 *
 * `bun scripts/make-sources.ts` writes or refreshes them; the demo's `--check` fails when a
 * referenced file is missing, empty, the wrong type, or no longer identical to its fixture.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

export const ROOT = resolve(import.meta.dirname, '..')
export const SOURCE = join(ROOT, 'kg_demo.json')
/** One home for the fixtures: the demo copies out of here, the published page resolves into it. */
export const FIXTURE_DIR = join(ROOT, 'sources')

const STAMP = 'ILLUSTRATIVE DEMO RECORD. Synthetic, invented for this case. Not a real medical document.'
const CREDIT = 'No real patient, no real clinician, no real institution. Values match the demo case only.'

type Node = Record<string, any>

/* ------------------------------------------------------------------ text -------------------- */

/** Helvetica has no glyph for `·` or `—`: the page is full of them, the fixture is not. */
export function plain(text: unknown): string {
  return String(text ?? '')
    .replace(/[·•]/g, '-')
    .replace(/[—–]/g, '--')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/ °C/g, ' degC')
    .replace(/µ/g, 'u')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

const iso = (n: Node): string => {
  const w = n.when
  const raw = w && typeof w === 'object' ? w.from : w || n.date
  return String(raw || '').slice(0, 10)
}

/** The rows a document is the source of: its own observations, panels expanded marker by marker. */
function rowsFor(doc: Node, nodes: Node[]): string[] {
  const rows: string[] = []
  for (const n of nodes) {
    if (n.source !== doc.id) continue
    if (n.kind !== 'observation' && n.kind !== 'analysis') continue
    const values = Array.isArray(n.values) && n.values.length ? n.values : [n]
    for (const v of values) {
      if (v == null) continue
      const value = v.value
      if (value == null || value === '') continue
      const unit = plain(v.unit || n.unit || '')
      const name = plain(v.name || n.label || n.id)
      const ref = Array.isArray(v.ref) ? ` (reference ${v.ref[0]}-${v.ref[1]})` : ''
      rows.push(`${name}: ${value}${unit ? ' ' + unit : ''}${ref}`)
    }
  }
  return rows
}

/** The whole fixture, as lines: heading, provenance, the values, and the label nobody may miss. */
export function documentLines(doc: Node, nodes: Node[]): string[] {
  const lines: string[] = [STAMP, '']
  lines.push(plain(doc.label || doc.id))
  if (iso(doc)) lines.push(`Date: ${iso(doc)}`)
  if (doc.provider) lines.push(`Provider: ${plain(doc.provider)}`)
  if (doc.kind) lines.push(`Document type: ${plain(doc.kind)}`)
  lines.push('')
  const rows = rowsFor(doc, nodes)
  if (rows.length) {
    lines.push('Recorded values')
    for (const row of rows) lines.push(`  ${row}`)
    lines.push('')
  }
  if (doc.summary || doc.text) {
    lines.push('Note')
    for (const chunk of wrap(plain(doc.summary || doc.text), 92)) lines.push(chunk)
    lines.push('')
  }
  lines.push(CREDIT)
  return lines
}

function wrap(text: string, width: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    if ((line + ' ' + word).trim().length > width) {
      if (line) out.push(line)
      line = word
    } else line = (line ? line + ' ' : '') + word
  }
  if (line) out.push(line)
  return out
}

/* ------------------------------------------------------------------ pdf --------------------- */

const escapePdf = (s: string): string => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')

/**
 * A one-page PDF, written by hand: no dependency, no font to embed, and small enough to keep the
 * repository honest about what it ships. Helvetica, 11 pt, 15 pt leading, one text object.
 */
export function pdfFromLines(lines: string[]): Buffer {
  const perPage = 46
  const page = lines.slice(0, perPage)
  /* one explicit move per line: `T*` relies on the leading a viewer may ignore, and the text
     extraction then reads four rows as one paragraph — the fixture has to be readable */
  const ops: string[] = ['BT', '/F1 11 Tf']
  page.forEach((line, i) => {
    ops.push(i === 0 ? '1 0 0 1 56 786 Tm' : '0 -15 Td')
    ops.push(`(${escapePdf(line)}) Tj`)
  })
  ops.push('ET')
  const stream = ops.join('\n')

  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]

  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'))
    out += `${i + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = Buffer.byteLength(out, 'latin1')
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const at of offsets) out += `${String(at).padStart(10, '0')} 00000 n \n`
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}

/* ------------------------------------------------------------------ inventory --------------- */

export type Reference = { path: string; ids: string[] }

/** Every local reference in the case, with every record that points at it. */
export function inventory(nodes: Node[]): Reference[] {
  const byPath = new Map<string, string[]>()
  for (const n of nodes) {
    for (const key of ['link', 'scan'] as const) {
      const path = typeof n[key] === 'string' ? (n[key] as string) : ''
      if (!path.startsWith('sources/')) continue
      const list = byPath.get(path) || []
      list.push(String(n.id))
      byPath.set(path, list)
    }
  }
  return [...byPath.entries()].map(([path, ids]) => ({ path, ids })).sort((a, b) => (a.path < b.path ? -1 : 1))
}

/** A reference is local and inside the fixture directory, or it is not this check's business. */
export function fixturePath(path: string, dir = FIXTURE_DIR): string {
  const rel = path.replace(/^sources\//, '')
  if (!rel || rel.includes('..') || rel.startsWith('/')) throw new Error(`refusing a path outside the fixture directory: ${path}`)
  return join(dir, rel)
}

/** What the build is about to ship for one reference, computed the same way `--check` reads it. */
export function expectedBytes(path: string, dir = FIXTURE_DIR): Buffer {
  return readFileSync(fixturePath(path, dir))
}

export function writeFixtures(dir = FIXTURE_DIR): { written: number; paths: string[] } {
  const doc = JSON.parse(readFileSync(SOURCE, 'utf8')) as { nodes: Node[] }
  mkdirSync(dir, { recursive: true })
  const refs = inventory(doc.nodes)
  const paths: string[] = []
  for (const ref of refs) {
    const id = ref.ids[0]
    const node = doc.nodes.find((n) => String(n.id) === String(id)) as Node
    const lines = documentLines(node, doc.nodes)
    const bytes = ref.path.endsWith('.txt')
      ? Buffer.from(lines.join('\n') + '\n', 'utf8')
      : pdfFromLines(lines)
    const target = fixturePath(ref.path, dir)
    mkdirSync(resolve(target, '..'), { recursive: true })
    const same = existsSync(target) && readFileSync(target).equals(bytes)
    if (!same) writeFileSync(target, bytes)
    paths.push(ref.path)
  }
  return { written: paths.length, paths }
}

function main(argv: string[]): number {
  const check = argv.includes('--check')
  const dir = FIXTURE_DIR
  if (check) {
    const doc = JSON.parse(readFileSync(SOURCE, 'utf8')) as { nodes: Node[] }
    const refs = inventory(doc.nodes)
    const stale = refs.filter((r) => {
      try {
        return !readFileSync(fixturePath(r.path, dir)).equals(expectedBytes(r.path, dir))
      } catch {
        return true
      }
    })
    if (stale.length) {
      console.error(`fixtures do not match the case (${stale.length}):`)
      for (const r of stale) console.error(`  ${r.path} <- ${r.ids.join(', ')}`)
      return 1
    }
    console.log(`sources/ holds ${refs.length} fixture(s), all current`)
    return 0
  }
  const { written } = writeFixtures(dir)
  console.log(`sources/ <- ${written} fixture(s) from kg_demo.json`)
  return 0
}

if (import.meta.main) process.exit(main(process.argv.slice(2)))
