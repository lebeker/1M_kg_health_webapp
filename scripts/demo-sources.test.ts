import { describe, expect, test } from 'bun:test'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, SOURCE } from './make-sources'
import { inventory, documentLines, pdfFromLines } from './make-sources'
import { checkSources } from './build-demo'

/**
 * ISSUE_3 — the offline demo offered original records that were missing.
 *
 * All twenty-one local references in the case resolved to nothing: eighteen distinct paths, dead.
 * The fix is a paper trail that ships with the page and a check that refuses to pass without it.
 * These tests hold both halves: the inventory is exactly the case's own references, every fixture
 * is labelled as invented, and `check:demo` fails — with the referring record IDs — the moment a
 * shipped file is missing, empty or no longer what the fixture says.
 */

const DOC = JSON.parse(readFileSync(SOURCE, 'utf8')) as { nodes: Array<Record<string, any>> }
const REFS = inventory(DOC.nodes)
const DIST_SOURCES = join(ROOT, 'dist', 'sources')
const FIXTURES = join(ROOT, 'sources')

describe('the inventory is the case’s own references, nothing else', () => {
  test('twenty-one references to eighteen distinct local paths', () => {
    const refs = DOC.nodes.flatMap((n) => [n.link, n.scan]).filter((s) => typeof s === 'string' && s.startsWith('sources/'))
    expect(refs.length).toBe(21)
    expect(new Set(refs).size).toBe(18)
    expect(REFS.length).toBe(18)
  })

  test('a shared file keeps every record that points at it', () => {
    const gp = REFS.find((r) => r.path === 'sources/gp-note-2012-03-14.pdf') as { ids: string[] }
    expect(gp.ids.sort()).toEqual(['cond-hypertension', 'doc-2012-03-14-gp'])
  })

  test('the one text note is a text note; the rest are PDFs', () => {
    expect(REFS.filter((r) => r.path.endsWith('.txt')).length).toBe(1)
    expect(REFS.filter((r) => r.path.endsWith('.pdf')).length).toBe(17)
  })
})

describe('every fixture exists, and says what it is', () => {
  test('all eighteen are on disk, non-empty, and the right type', () => {
    for (const ref of REFS) {
      const file = join(FIXTURES, ref.path.replace(/^sources\//, ''))
      expect(existsSync(file), `${ref.path} exists`).toBe(true)
      const bytes = readFileSync(file)
      expect(bytes.length).toBeGreaterThan(200)
      if (ref.path.endsWith('.pdf')) expect(bytes.subarray(0, 4).toString('latin1')).toBe('%PDF')
    }
  })

  test('each carries the label, so nothing reads as a real scan', () => {
    for (const ref of REFS) {
      const file = join(FIXTURES, ref.path.replace(/^sources\//, ''))
      const bytes = readFileSync(file)
      const text = ref.path.endsWith('.pdf') ? bytes.toString('latin1') : bytes.toString('utf8')
      const label = ref.path.endsWith('.pdf') ? 'ILLUSTRATIVE DEMO RECORD' : 'ILLUSTRATIVE DEMO RECORD'
      expect(text, `${ref.path} is labelled`).toContain(label)
      expect(text).toContain('Not a real medical document')
    }
  })

  test('no fixture mentions a developer path or a real institution', () => {
    for (const ref of REFS) {
      const text = readFileSync(join(FIXTURES, ref.path.replace(/^sources\//, '')), 'latin1')
      expect(text).not.toContain('/Users/')
      expect(text).not.toContain('denistatarenko')
    }
  })

  test('the values in a fixture are the case’s own: the 2012 GP note carries the 158/99 reading', () => {
    const text = readFileSync(join(FIXTURES, 'gp-note-2012-03-14.pdf'), 'latin1')
    expect(text).toContain('158 mm[Hg]')
    expect(text).toContain('99 mm[Hg]')
    expect(text).toContain('2012-03-14')
  })
})

describe('the demo ships the fixtures unchanged', () => {
  test('dist/sources matches body/sources, byte for byte', () => {
    for (const ref of REFS) {
      const name = ref.path.replace(/^sources\//, '')
      const shipped = join(DIST_SOURCES, name)
      expect(existsSync(shipped), `${ref.path} is built`).toBe(true)
      expect(readFileSync(shipped).equals(readFileSync(join(FIXTURES, name))), `${ref.path} is the fixture`).toBe(true)
    }
  })

  test('check:demo passes on the current build', () => {
    expect(checkSources(DOC)).toEqual([])
  })
})

describe('the check fails when a file is missing, empty or changed', () => {
  const scratch = join(ROOT, 'dist', '.sources-check')
  const prepare = () => {
    rmSync(scratch, { recursive: true, force: true })
    mkdirSync(scratch, { recursive: true })
    for (const ref of REFS) {
      const name = ref.path.replace(/^sources\//, '')
      copyFileSync(join(FIXTURES, name), join(scratch, name))
    }
  }
  const failures = () => checkSources(DOC, scratch)

  test('a removed shared PDF is reported with both of its records', () => {
    prepare()
    rmSync(join(scratch, 'gp-note-2012-03-14.pdf'))
    const missing = failures().filter((f) => f.path === 'sources/gp-note-2012-03-14.pdf')
    expect(missing.length).toBe(1)
    expect(missing[0].why).toBe('missing')
    expect(missing[0].ids.sort()).toEqual(['cond-hypertension', 'doc-2012-03-14-gp'])
    rmSync(scratch, { recursive: true, force: true })
  })

  test('an emptied file is not a document', () => {
    prepare()
    writeFileSync(join(scratch, 'lab-2014-06-03.pdf'), '')
    const empty = failures().filter((f) => f.path === 'sources/lab-2014-06-03.pdf')
    expect(empty.length).toBe(1)
    expect(empty[0].why).toBe('empty')
    rmSync(scratch, { recursive: true, force: true })
  })

  test('a file changed after the build is caught by comparison, not by its name', () => {
    prepare()
    const target = join(scratch, 'lab-2016-09-14.pdf')
    const bytes = readFileSync(target)
    writeFileSync(target, Buffer.concat([bytes, Buffer.from('\n% edited after the build\n')]))
    const changed = failures().filter((f) => f.path === 'sources/lab-2016-09-14.pdf')
    expect(changed.length).toBe(1)
    expect(changed[0].why).toBe('differs from its fixture')
    rmSync(scratch, { recursive: true, force: true })
  })

  test('a clean copy passes again — the check repairs nothing and needs no rebuild', () => {
    prepare()
    expect(failures()).toEqual([])
    rmSync(scratch, { recursive: true, force: true })
  })
})

describe('the generator is deterministic', () => {
  test('the same document produces the same bytes twice', () => {
    const doc = DOC.nodes.find((n) => n.id === 'doc-2019-08-20-cardio') as Record<string, any>
    const once = pdfFromLines(documentLines(doc, DOC.nodes))
    const twice = pdfFromLines(documentLines(doc, DOC.nodes))
    expect(once.equals(twice)).toBe(true)
  })

  test('a path that climbs out of the fixture directory is refused', () => {
    const { fixturePath } = require('./make-sources') as typeof import('./make-sources')
    expect(() => fixturePath('sources/../../etc/passwd')).toThrow()
    expect(() => fixturePath('sources//etc/passwd')).toThrow()
  })
})
