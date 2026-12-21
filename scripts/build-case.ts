#!/usr/bin/env bun
/**
 * SCRUM-48 — the published case page.
 *
 * GitHub Pages serves this repository from `main` at its root, and `case.html` there is the one
 * case page a reader can open without cloning anything. `dist/` is never published, so a reader who
 * followed a link into it got nothing: the page is generated from the template and the case
 * document, with one `<base>` naming `body/`.
 *
 * The root (`index.html`) is not this build's output. It is the page that *explains the app* — the
 * ask, the result, the map, what the document carries, what was checked, what it exposed, and every
 * control — the way a product page does, with the case embedded in it as one part. Writing the case
 * into the root as well made the site a single page with no explanation anywhere but a README; the
 * root is hand-written and this build must never touch it.
 *
 * `case.html` is that artifact with one thing added: a `<base>` naming `body/`.
 * The page addresses its own assets relatively (`lib/…` and the model loader's `models/${file}.glb`)
 * and they live under `body/`, so one element makes every relative URL in the page resolve where it
 * does beside `dist/`. Nothing else differs apart from the build stamp (the clock the builder puts
 * in the page, which no comparison can hold): the markup, the styles and every byte of the payload
 * are the artifact's own, and `scripts/published-case.test.ts` holds both files to the output of
 * `buildDemo()` so they cannot drift from the template, the case document or each other.
 *
 * The template stays empty (`body/index.html` is what a reader's own document is rendered from) and
 * these pages are the case: opening one is a view and still writes nothing into storage.
 *
 *   bun scripts/build-case.ts           # write case.html
 *   bun scripts/build-case.ts --check   # fail if case.html is stale or missing
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ROOT, SOURCE, TEMPLATE, buildDemo, unstamped } from './build-demo'
import { validateKg } from './lib/kg-contract'

/** The documented address: `<site>/case.html`. */
export const PUBLISHED = join(ROOT, 'case.html')
/** The explainer at the root; hand-written, never generated — see the note at the top. */
export const ROOT_PAGE = join(ROOT, 'index.html')
/** One generated page, one address. The root is not a copy of it and is not written here. */
export const PAGES: Array<{ path: string; name: string }> = [{ path: PUBLISHED, name: 'case.html' }]
/** Where the page's own assets live, seen from the root the published site is served at. */
export const ASSET_ROOT = 'body/'
/** One element, and no second way for a URL in the page to resolve. */
export const BASE = `<base href="${ASSET_ROOT}">`
/** A `<base>` has to precede every URL-bearing element, so it goes after the charset declaration. */
const HEAD_ANCHOR = '<meta charset="utf-8">'

const byteSize = (text: string): number => Buffer.byteLength(text, 'utf8')

/**
 * The published page: the artifact, with the one `<base>` its address needs.
 *
 * Throws on a template that carries the anchor twice or not at all — a `<base>` in the wrong place
 * is a page whose scripts all 404, and that should fail here rather than on a reader's screen.
 */
/**
 * ISSUE_3: the published page's `<base>` is `body/`, so a link the document writes as
 * `sources/…pdf` would look for `body/sources/…` — a directory the template must not carry (no
 * file under `body/` may name one use case). The fixtures live at the site root, one step above
 * that base, so the published copy of the document points `../sources/…`; the demo artifact keeps
 * the plain path and ships `dist/sources`. One document, two addresses, both resolvable.
 */
export function withPublishedLinks(doc: unknown): unknown {
  const copy = JSON.parse(JSON.stringify(doc)) as { nodes?: Array<Record<string, any>> }
  for (const node of copy.nodes || []) {
    for (const key of ['link', 'scan']) {
      const value = node[key]
      if (typeof value === 'string' && value.startsWith('sources/')) node[key] = '../' + value
    }
  }
  return copy
}

export function publishCase(template: string, doc: unknown): string {
  const built = buildDemo(template, withPublishedLinks(doc))
  const found = built.split(HEAD_ANCHOR).length - 1
  if (found !== 1) throw new Error(`body/index.html must carry exactly one ${HEAD_ANCHOR}, found ${found}`)
  return built.replace(HEAD_ANCHOR, `${HEAD_ANCHOR}${BASE}`)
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

  const published = publishCase(template, doc)

  if (argv.includes('--check')) {
    let stale = 0
    for (const page of PAGES) {
      let onDisk = ''
      try {
        onDisk = readFileSync(page.path, 'utf8')
      } catch {
        console.error(`${page.name} is missing — run \`bun run build:case\``)
        stale += 1
        continue
      }
      if (unstamped(onDisk) !== unstamped(published)) {
        console.error(`${page.name} is stale — run \`bun run build:case\``)
        stale += 1
      }
    }
    if (stale > 0) return 1
    console.log(`the published case page is current (${byteSize(published)} bytes); index.html is the explainer`)
    return 0
  }

  for (const page of PAGES) writeFileSync(page.path, published)
  console.log(`case.html <- kg_demo.json + ${BASE} (${byteSize(published)} bytes); index.html left alone`)
  return 0
}

if (import.meta.main) process.exit(main(process.argv.slice(2)))
