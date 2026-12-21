import { describe, expect, test } from 'bun:test'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { ARTIFACT, ROOT, TEMPLATE, buildDemo, serialize, unstamped } from './build-demo'
import { ASSET_ROOT, BASE, PAGES, PUBLISHED, ROOT_PAGE, publishCase } from './build-case'

/**
 * The published site has two pages, and they are different things.
 *
 * `case.html` is the case: the artifact, built from the template and the document, with one
 * `<base>` naming `body/` so its own assets resolve from the repository root Pages serves.
 *
 * `index.html` is the page that explains the app: what was asked, what the document carries, what
 * was checked, what it exposed, what every control does — with the case embedded in it as one part,
 * the way the science viewer's landing page does. It is hand-written and this build never touches
 * it. Before this split the root *was* the case, which made the whole site one app with no
 * explanation anywhere but a README; the tests below are why neither half can drift back.
 */

const template = readFileSync(TEMPLATE, 'utf8')
const doc: unknown = JSON.parse(readFileSync(join(ROOT, 'kg_demo.json'), 'utf8'))
const onDisk = PAGES.map((page) => [page.name, readFileSync(page.path, 'utf8')] as const)
const published = new Map(onDisk).get('case.html') as string
const landing = readFileSync(ROOT_PAGE, 'utf8')

/**
 * Every `src`/`href` a page carries that a browser resolves relative to the document, minus the
 * `<base>` itself (which names a directory, not a file). A URL that is absolute, data or a fragment
 * resolves without the page's address and is none of this file's business.
 */
function references(html: string): string[] {
  return [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)]
    .map((match) => match[1])
    .filter((url) => !/^(?:https?:|data:|mailto:|#)/.test(url))
    .filter((url) => !url.endsWith('/'))
}

/** The `<script id="kg-graph">` payload, as the page's own reader would take it. */
function payload(html: string): string {
  const match = html.match(/<script id="kg-graph" type="application\/json">([\s\S]*?)<\/script>/)
  if (!match) throw new Error('no #kg-graph payload')
  return match[1]
}

describe('the published case page is built from the template and the document', () => {
  test('the one generated page on disk is the builder output, byte for byte', () => {
    // the build stamp is a clock, so it is compared out: what must match is everything the build
    // derived from the template and the document
    expect(PAGES.map((page) => page.name)).toEqual(['case.html'])
    expect(PUBLISHED).toBe(join(ROOT, 'case.html'))
    const built = unstamped(publishCase(template, doc))
    expect(unstamped(published)).toBe(built)
    expect(published).toMatch(/<meta name="kg-build" content="[^"]+">/)
  })

  test('the explainer is not generated from the template', () => {
    // the split is the point: a build that writes the root again turns the site back into an app
    // with no explanation, and this fails before that ships
    expect(ROOT_PAGE).toBe(join(ROOT, 'index.html'))
    expect(landing).not.toContain(BASE)
    expect(landing).not.toContain('__KG_GRAPH__')
    expect(landing).not.toContain('id="kg-graph"')
    expect(landing).not.toContain('id="stage"')
    expect(landing).not.toContain('<meta name="kg-build"')
    expect(landing).toMatch(/<title>[^<]*health map[^<]*<\/title>/)
  })

  test('the only difference from dist/demo.html is the one <base> and the source prefix', () => {
    // a hand-edited page fails here instead of drifting from the template and the case document.
    // The stamp is compared out: the two files were built minutes apart. ISSUE_3 adds the second
    // deliberate difference — the published address resolves `../sources/…` from its `body/` base,
    // where the demo ships `sources/…` beside itself.
    expect(unstamped(published.replace(BASE, '').split('../sources/').join('sources/')))
      .toBe(unstamped(buildDemo(template, doc)))
    expect(published.split(BASE).length - 1).toBe(1)
  })

  test('the payload is the case document, and the artifact carries the same bytes', () => {
    // the published copy rewrites only the local source paths, and only to `../sources/…`
    const shipped = JSON.parse(payload(published)) as { nodes: Array<Record<string, any>> }
    const expected = JSON.parse(JSON.stringify(doc)) as { nodes: Array<Record<string, any>> }
    for (const node of expected.nodes) {
      for (const key of ['link', 'scan']) {
        if (typeof node[key] === 'string' && node[key].startsWith('sources/')) node[key] = '../' + node[key]
      }
    }
    expect(shipped).toEqual(expected)
    const demo = JSON.parse(payload(readFileSync(ARTIFACT, 'utf8'))) as { nodes: Array<Record<string, any>> }
    expect(demo).toEqual(doc)
    // the document itself is what makes a page: a placeholder is what the template starts with
    expect(payload(published)).not.toBe('__KG_GRAPH__')
    expect(serialize(doc).length).toBeGreaterThan(1000)
  })

  test('the <base> comes before every element whose URL it decides', () => {
    const base = published.indexOf(BASE)
    expect(base).toBeGreaterThan(published.indexOf('<head>'))
    expect(base).toBeLessThan(published.indexOf('<script src='))
    expect(base).toBeLessThan(published.indexOf('<script id="kg-graph"'))
    expect(base).toBeLessThan(published.indexOf('<body>'))
  })
})

describe('the explainer at the root is the product explained, not the app again', () => {
  test('it shows the app and offers it, its document and its guide', () => {
    // pictures first: a product page for a visual app that opens on a wall of text is a page nobody
    // scrolls. The shots are taken from this build by `node scripts/shots.mjs`.
    expect(landing).toContain('src="docs/img/app.jpg"')
    expect(landing).toContain('src="docs/img/graph.jpg"')
    expect(landing).toContain('src="docs/img/forecast.jpg"')
    expect(landing).toContain('src="docs/img/card.jpg"')
    expect(landing).toContain('src="docs/img/timeline.jpg"')
    expect(landing).toContain('href="case.html"')
    expect(landing).toContain('href="kg_demo.json" download')
    expect(landing).toContain('href="docs/how-to/"')
  })

  test('the guided case links to four distinct records and the three dedicated views', () => {
    const tour = readFileSync(join(ROOT, 'docs/tour/tour.js'), 'utf8')
    const ids = [...(landing + tour).matchAll(/case\.html#record=([a-z0-9-]+)/g)].map(m => m[1])
    const nodes = (doc as { nodes: Array<{ id: string }> }).nodes
    expect(new Set(ids).size).toBe(4)
    for (const id of ids) expect(nodes.some(n => n.id === id)).toBe(true)
    for (const name of ['graph', 'card', 'forecast']) {
      expect(landing).toContain(`href="case.html#${name}"`)
    }
  })

  test('the promise of the forecast is stated, with its number and its levers', () => {
    expect(landing).toContain('74.5')
    expect(landing).toContain('8.5 years remaining')
    // the page sells an argument, not a prediction: the six priced factors are on it
    for (const effect of ['−1.6', '−0.6', '−0.4', '−1.3', '+0.3', '−2.1']) {
      expect(landing).toContain(effect)
    }
    expect(landing).toContain('80.95')
  })

  test('it states the document’s own numbers rather than a copy that can drift', () => {
    const nodes = (doc as { nodes: Array<{ kind: string }> }).nodes
    const edges = (doc as { edges: unknown[] }).edges
    const count = (kind: string) => nodes.filter((n) => n.kind === kind).length
    expect(landing).toContain(`<b>${nodes.length}</b><span>nodes</span>`)
    expect(landing).toContain(`<b>${edges.length}</b><span>edges</span>`)
    for (const kind of ['document', 'observation', 'encounter', 'condition', 'medication',
      'procedure', 'immunization', 'device', 'allergy', 'prognosis']) {
      expect(landing).toContain(`<code>${kind}</code></td><td class="num">${count(kind)}</td>`)
    }
  })

  test('every local link it carries resolves on the site that serves it', () => {
    for (const url of references(landing)) {
      // Pages publishes the repository root and never `dist/`: a link into it is a 404 with a
      // local file behind it, which is exactly the kind of dead end a disk check cannot see
      expect(url.startsWith('dist/')).toBe(false)
      expect(existsSync(join(ROOT, url.split('#')[0]))).toBe(true)
    }
  })

  test('the prose is about the product, never about the build’s own repair history', () => {
    // a landing page is read by someone deciding whether the app is useful to them: a changelog of
    // the defects this repository fixed belongs in the commit log, not on the product page
    for (const part of ['The record', 'The forecast', 'The graph', 'The card',
      'Where this record is thin', 'Who it is for']) {
      expect(landing).toContain(`<h2>${part}`)
    }
    expect(landing).not.toContain('What it exposed')
    expect(landing).not.toMatch(/\b\d{3,4} tests\b/)
  })

  test('every screenshot it carries is a real file of a real size', () => {
    const shots = [...landing.matchAll(/src="(docs\/img\/[^"]+)"/g)].map((m) => m[1])
    expect(shots.length).toBeGreaterThanOrEqual(5)
    for (const shot of shots) {
      const path = join(ROOT, shot)
      expect(existsSync(path)).toBe(true)
      expect(statSync(path).size).toBeGreaterThan(20_000)
    }
  })
})

describe('every relative URL the published case page carries resolves from the repository root', () => {
  test('the base names a directory the site serves', () => {
    expect(existsSync(join(ROOT, ASSET_ROOT))).toBe(true)
  })

  test('the scripts the template names, and the model path, all exist where the site serves them', () => {
    const relative = references(published)
    /* the count is the template's, not a number typed here: the card added a fifteenth module
       and a literal 14 turned a new script into a red test instead of a check */
    expect(relative).toEqual(references(template))
    expect(relative).toContain('lib/card-view.js')
    for (const url of relative) expect(existsSync(join(ROOT, ASSET_ROOT, url))).toBe(true)
    // the models are loaded by the page's own loader from a path it builds, not from an
    // attribute: `models/${file}.glb`, which the <base> resolves exactly like the script tags
    const loader = /\bmodels\/\$\{\w+\}\.glb/.exec(published)
    expect(loader).not.toBeNull()
    const model = (loader as RegExpExecArray)[0].replace(/\$\{\w+\}/, 'cardio')
    expect(existsSync(join(ROOT, ASSET_ROOT, model))).toBe(true)
  })
})

describe('the published page is a view and never a record', () => {
  test('it carries no storage API and no fetch of its own', () => {
    // the page has no write path at all, so "opening the case stores nothing" is structural
    expect(published).not.toMatch(/localStorage|sessionStorage|indexedDB|document\.cookie|navigator\.storage/)
    expect(published).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|new WebSocket/)
  })

  test('it carries no control that loads the case: the case is already in it', () => {
    expect(published).not.toMatch(/loadDemo|load-demo/i)
    expect(published).not.toMatch(/>\s*load the demo\s*</i)
    // the word is the template contract's: `grep -ri demo body/` is clean, and the published copy
    // is the same page, so it cannot be the one place the use case leaks in
    expect(published).not.toMatch(/\bdemo\b/i)
  })

  test('the document in it is the invented case, labelled in its own title', () => {
    const meta = (doc as { meta?: { title?: string } }).meta
    expect(String(meta?.title)).toContain('invented')
    expect(published).toContain(String(meta?.title))
    // and the explainer says so in its own words, in the first paragraph a reader meets
    expect(landing.toLowerCase()).toContain('invented')
  })
})

describe('the viewer’s entry document is not the site', () => {
  test('it lives at graph.html, where the build can emit it', () => {
    const entry = readFileSync(join(ROOT, 'graph.html'), 'utf8')
    expect(entry).toContain('src="/src/main.tsx"')
    // the graph page's own slots, still placeholders: the template contract is about body/
    expect(entry).toContain('__KG_GRAPH__')
    expect(entry).toContain('__KG_DOCS__')
    // and it is not a case page: the case never leaks into the viewer's source document
    expect(entry).not.toContain(BASE)
  })
})
