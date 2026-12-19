#!/usr/bin/env bun
/**
 * SCRUM-51 — build the case page from the template and the case document.
 *
 * `body/index.html` is the template: it carries the `#kg-graph` placeholder and nothing else, and
 * it never fetches a sidecar. `kg_demo.json` is the case. This build puts the one into the other
 * and writes `dist/demo.html` — so the invented case lives in one document and one build output,
 * never in the template a reader's own page is rendered from.
 *
 * Nothing about the page changes with the data: the output is the template with the placeholder
 * replaced, byte for byte — plus the build stamp (`buildStamp()` stamps the page itself, so "is
 * this the new file?" is answerable from the page). The stamp is the one thing that changes between
 * two builds of the same inputs, so every comparison of a built page to its source goes through
 * `unstamped()`: the content is compared, the clock is not.
 *
 *   bun scripts/build-demo.ts           # write dist/demo.html
 *   bun scripts/build-demo.ts --check   # fail if the artifact on disk is stale
 *
 * The contract gate runs first: an artifact built from a document the schema rejects is a case
 * nobody can trust. The serialization is exported so the tests can prove the artifact is exactly
 * this function's output — a hand-edited page in `dist/` fails CI instead of drifting.
 */
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { validateKg } from './lib/kg-contract'
import { inventory, expectedBytes } from './make-sources'

export const ROOT = resolve(import.meta.dirname, '..')
export const TEMPLATE = join(ROOT, 'body', 'index.html')
export const SOURCE = join(ROOT, 'kg_demo.json')
export const OUT = join(ROOT, 'dist')
export const ARTIFACT = join(OUT, 'demo.html')
/**
 * The page's siblings, under the relative names the page itself uses. `lib/` is 800 kB and copied;
 * `models/` is 95 MB of tracked content and linked, because a build must not duplicate it.
 */
export const ASSETS: Array<{ from: string; to: string; link?: string }> = [
  { from: join(ROOT, 'body', 'lib'), to: join(OUT, 'lib') },
  { from: join(ROOT, 'body', 'models'), to: join(OUT, 'models'), link: join('..', 'body', 'models') },
  /* ISSUE_3: the case's own paper trail. Twenty-one references, eighteen files, and not one of
     them existed — every "open the source" in the demo was a dead end. The fixtures are authored
     by `scripts/make-sources.ts` and copied here unchanged, so a `file://` reader gets the same
     document an HTTP reader does. */
  { from: join(ROOT, 'sources'), to: join(OUT, 'sources') },
]
export const PLACEHOLDER = '__KG_GRAPH__'
/**
 * SCRUM-78 — the regional card packs (`card-profiles/*.json`) travel with the page for the same
 * reason the document does: a page opened from `file://` cannot fetch a sibling, and the Medical
 * Card's section order, required list and date format are data (docs/components/card.md), not
 * something the template may carry itself. They are inlined as one JSON array, sorted by file name;
 * `CardView.packFor()` picks the pack `meta.profile.region` names.
 */
export const CARD_PACKS = join(ROOT, 'card-profiles')
export const PACKS_PLACEHOLDER = '__KG_CARD_PACKS__'
const PACKS_SCRIPT_OPEN = '<script id="kg-card-packs" type="application/json">'
const packsMarker = `${PACKS_SCRIPT_OPEN}${PACKS_PLACEHOLDER}</script>`
/**
 * The page is UTF-8 and full of `·` and `—`: a string's `length` is not its size on disk, and the
 * number this build prints should be the one `ls -l` prints.
 */
const byteSize = (text: string): number => Buffer.byteLength(text, 'utf8')

const SCRIPT_OPEN = '<script id="kg-graph" type="application/json">'
const SCRIPT_CLOSE = '</script>'

/** The template's one payload slot, with the placeholder still in it. */
const marker = `${SCRIPT_OPEN}${PLACEHOLDER}${SCRIPT_CLOSE}`

/**
 * One JSON document, safe to inline in a `<script>` element. `<` is legal inside a JSON string, so
 * every one of them is written as the escape `\u003c`: the document survives the round trip and the
 * parser never sees a tag.
 */
export function serialize(doc: unknown): string {
  return JSON.stringify(doc).replace(/</g, '\\u003c')
}

/** The artifact: the template with the placeholder replaced by the document. Throws on a template
 *  that lost its slot — a page with two payloads would silently render the wrong one. */
export function buildDemo(template: string, doc: unknown, packs: unknown[] = loadCardPacks()): string {
  const count = template.split(marker).length - 1
  if (count !== 1) {
    throw new Error(`body/index.html must carry exactly one ${marker}, found ${count}`)
  }
  const packCount = template.split(packsMarker).length - 1
  if (packCount !== 1) {
    throw new Error(`body/index.html must carry exactly one ${packsMarker}, found ${packCount}`)
  }
  const stamp = buildStamp()
  return template
    .replace(packsMarker, `${PACKS_SCRIPT_OPEN}${serialize(packs)}</script>`)
    .replace(marker, `${SCRIPT_OPEN}${serialize(doc)}${SCRIPT_CLOSE}`)
    .replace('<title>My health story</title>',
      `<title>My health story</title><meta name="kg-build" content="${stamp}">`)
    .replace('<b class="only-main">My health story</b>',
      `<b class="only-main" title="built ${stamp}">My health story</b>`)
}

/**
 * The packs, sorted by file name, as one array: `card-profiles/eu.json`, `ips.json`, `us.json`.
 * A directory with no pack is refused rather than rendered: a card with no section order would print
 * an empty page and call it a document with nothing in it.
 */
export function loadCardPacks(dir = CARD_PACKS): unknown[] {
  const files = readdirSync(dir).filter((name) => name.endsWith('.json')).sort()
  if (!files.length) throw new Error(`${dir} carries no card pack (*.json)`)
  return files.map((name) => JSON.parse(readFileSync(join(dir, name), 'utf8')) as unknown)
}

/** The build's own clock, to the second: the one value in the output that two builds disagree on. */
export function buildStamp(): string {
  return new Date().toISOString().replace(/\..*$/, 'Z')
}

/**
 * The page with its build stamp taken out, so a built page can be compared to its source (and to
 * another build of the same source) on content alone. The stamp is deliberately not comparable: it
 * is a clock, so a `--check` that compared it could only pass in the second it was built, and the
 * tests that hold `dist/demo.html` and the two published copies to the builder's output would be
 * green or red depending on when they ran. Every such comparison goes through this.
 *
 * Narrow on purpose: a `<meta name="kg-build">` and the wordmark's `title="built …"`, never a
 * reader's own title attribute.
 */
export function unstamped(html: string): string {
  return html
    .replace(/<meta name="kg-build" content="[^"]*">/g, '')
    .replace(/ title="built [^"]*"/g, '')
    .replace(MODELS_BLOCK, '')
}

/**
 * The body, carried by the page.
 *
 * A browser refuses to read a `.glb` over `file://`: the fetch comes back empty and the 3D layer
 * has nothing to draw. That is not a thing a reader can fix from the address bar, so the artifact
 * carries the models itself — gzipped, base64'd, one JSON object under one script element — and the
 * page unpacks them with `DecompressionStream` instead of asking the network. The published copies
 * (`index.html`, `case.html`) keep fetching, because they live on an origin that can serve files.
 *
 * `data-sha` is the digest of the ten model files: `--check` compares it, so a body that changed on
 * disk cannot hide behind an artifact that still holds the old bytes.
 */
export const MODELS_BLOCK = /<script id="kg-models"[^>]*>[\s\S]*?<\/script>/
const MODEL_DIR = join(ROOT, 'body', 'models')
/** Every file `ANATOMY_FILES` names for both bodies — see body/index.html. */
export const MODEL_FILES = [
  'skin', 'skinbits2', 'bones', 'organs', 'heart', 'spleen', 'reproductive-male',
  'skin-female2', 'skinbits-female', 'reproductive-female'
]

export function packModels(): { tag: string; sha: string } {
  const hash = createHash('sha256')
  const payload: Record<string, string> = {}
  let raw = 0
  let gz = 0
  for (const file of MODEL_FILES) {
    const bytes = readFileSync(join(MODEL_DIR, `${file}.glb`))
    hash.update(bytes)
    raw += bytes.length
    const packed = gzipSync(bytes, { level: 9 })
    gz += packed.length
    payload[file] = packed.toString('base64')
  }
  const sha = hash.digest('hex').slice(0, 16)
  /* what the page says to the reader has to be the truth about its own bytes: raw size, packed
     size, and how many files — the question used to promise a 16.6 MB download that never happens */
  const mb = (n: number) => (n / 1e6).toFixed(1)
  const tag = `<script id="kg-models" type="application/json" data-sha="${sha}" ` +
    `data-mb="${mb(raw)}" data-gz="${mb(gz)}" data-count="${MODEL_FILES.length}">${JSON.stringify(payload)}</script>`
  return { tag, sha }
}

/**
 * What `--check` owes a reader about the paper trail, computed without repairing anything: for
 * every local reference in the case, the file the demo ships must exist, be non-empty, carry the
 * suffix its path promises, and be byte-identical to the fixture it was copied from. A reference
 * outside `sources/` (an external URL) is not this check's business and is reported separately by
 * the manifest tests.
 */
export function checkSources(
  doc: { nodes: Array<Record<string, any>> },
  dir = join(OUT, 'sources'),
): Array<{ path: string; ids: string[]; why: string }> {
  const out: Array<{ path: string; ids: string[]; why: string }> = []
  for (const ref of inventory(doc.nodes)) {
    const name = ref.path.replace(/^sources\//, '')
    const shipped = join(dir, name)
    if (!existsSync(shipped)) { out.push({ ...ref, why: 'missing' }); continue }
    const bytes = readFileSync(shipped)
    if (bytes.length === 0) { out.push({ ...ref, why: 'empty' }); continue }
    const expected = ref.path.endsWith('.pdf') ? '%PDF' : ref.path.endsWith('.txt') ? '' : null
    if (expected === null) { out.push({ ...ref, why: 'not a document type the demo ships' }); continue }
    if (expected && bytes.subarray(0, 4).toString('latin1') !== expected) { out.push({ ...ref, why: 'not a PDF' }); continue }
    let fixture: Buffer
    try { fixture = expectedBytes(ref.path) } catch { out.push({ ...ref, why: 'no fixture to compare with' }); continue }
    if (!bytes.equals(fixture)) out.push({ ...ref, why: 'differs from its fixture' })
  }
  return out
}

/** Put the page's assets where the page looks for them, replacing whatever an earlier build left. */
export function installAssets(out = OUT): void {
  mkdirSync(out, { recursive: true })
  for (const asset of ASSETS) {
    if (!existsSync(asset.from)) continue
    rmSync(asset.to, { recursive: true, force: true })
    if (asset.link) symlinkSync(asset.link, asset.to, 'dir')
    else cpSync(asset.from, asset.to, { recursive: true })
  }
}

function main(argv: string[]): number {
  const template = readFileSync(TEMPLATE, 'utf8')
  const doc: unknown = JSON.parse(readFileSync(SOURCE, 'utf8'))

  const issues = validateKg(doc)
  if (issues.length > 0) {
    console.error(`kg_demo.json fails the kg/1-health contract (${issues.length} issue(s)):`)
    for (const issue of issues) console.error(`  ${issue.path}: ${issue.message}`)
    return 1
  }

  let built: string
  try {
    built = buildDemo(template, doc)
  } catch (error) {
    console.error((error as Error).message)
    return 1
  }

  /* the body travels with the page: this artifact is opened from the file system, where a browser
     will not fetch a .glb. The bytes sit in one script element and the page inflates them. */
  const { tag, sha } = packModels()
  if (!built.includes('</body>')) {
    console.error('body/index.html has no </body>: the models have nowhere to go')
    return 1
  }
  built = built.replace('</body>', `${tag}</body>`)  // no extra newline: unstamped() must leave no scar

  if (argv.includes('--check')) {
    let onDisk = ''
    try {
      onDisk = readFileSync(ARTIFACT, 'utf8')
    } catch {
      console.error('dist/demo.html is missing — run `bun run build:demo`')
      return 1
    }
    if (unstamped(onDisk) !== unstamped(built)) {
      console.error('dist/demo.html is stale — run `bun run build:demo`')
      return 1
    }
    const onDiskSha = /<script id="kg-models"[^>]*data-sha="([^"]+)"/.exec(onDisk)?.[1]
    if (onDiskSha !== sha) {
      console.error('dist/demo.html carries an older body — run `bun run build:demo`')
      return 1
    }
    /* ISSUE_3: the HTML being current says nothing about the documents it links to. Every local
       reference is checked against the copy it shipped with — present, non-empty, right suffix,
       byte-identical to its fixture — and a failure names the records that point at it. */
    const sources = checkSources(doc as { nodes: Array<Record<string, any>> })
    if (sources.length) {
      console.error(`dist/sources is missing or stale for ${sources.length} reference(s):`)
      for (const s of sources) console.error(`  ${s.path} <- ${s.ids.join(', ')} (${s.why})`)
      return 1
    }
    console.log(`dist/demo.html is current (${byteSize(built)} bytes); ${inventory((doc as any).nodes).length} source(s) resolve`)
    return 0
  }

  mkdirSync(OUT, { recursive: true })
  writeFileSync(ARTIFACT, built)
  installAssets()
  console.log(`dist/demo.html <- kg_demo.json (${byteSize(built)} bytes)`)
  return 0
}

if (import.meta.main) process.exit(main(process.argv.slice(2)))
