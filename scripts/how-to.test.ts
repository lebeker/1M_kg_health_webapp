import { describe, expect, test } from 'bun:test'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

/**
 * The guide is the page's own manual, and for a while it was not.
 *
 * `docs/how-to/` was a byte-identical copy of the science viewer's walkthrough — its screenshots,
 * its vocabulary (sigma, rings, x/y · force), and a link into `../lynkuet/`, a case that does not
 * exist in this repository. A reader who pressed "what every button does" got another product's
 * manual. These tests hold the guide to this page: the regions it must cover, the app it must point
 * at, and the fact that it is not a copy of anything else.
 */

const ROOT = new URL('..', import.meta.url).pathname
const DIR = join(ROOT, 'docs/how-to')
const page = readFileSync(join(DIR, 'index.html'), 'utf8')

describe('the how-to explains this page, control by control', () => {
  test('it covers every region of the interface', () => {
    for (const region of ['The ruler', 'The top bar', 'The left column', 'The centre',
      'The right column', 'The graph view', 'The card and the profile']) {
      expect(page).toContain(region)
    }
    // and the promise the product page makes: what it never does
    expect(page).toContain('What the page never does')
  })

  test('each region says why, not only what', () => {
    // the why-lines are the part that a list of buttons never carries; count them, not their text
    const whys = page.match(/class="why"/g) ?? []
    expect(whys.length).toBeGreaterThanOrEqual(6)
  })

  test('it puts the live app on the same screen, at the published address', () => {
    expect(page).toContain('<iframe src="../../case.html"')
    // the app must exist where the guide points: /docs/how-to/../../case.html = /case.html
    expect(existsSync(join(DIR, '../../case.html'))).toBe(true)
  })

  test('every local link and image resolves from docs/how-to/', () => {
    const urls = [...page.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((m) => m[1])
      .filter((u) => !/^(?:https?:|data:|mailto:|#)/.test(u))
    expect(urls.length).toBeGreaterThan(2)
    for (const url of urls) {
      const target = resolve(DIR, url)
      expect(existsSync(target)).toBe(true)
    }
  })

  test('it is not the science viewer’s manual: no foreign vocabulary, no foreign case', () => {
    for (const foreign of ['lynkuet', 'catmap', 'sigma', 'x/y · force', 'orbits-3d.png',
      'legend.png', 'topbar.png', 'panel.png']) {
      expect(page.toLowerCase()).not.toContain(foreign.toLowerCase())
    }
    // and the screenshots that came with it are gone from the directory
    const files = readdirSync(DIR)
    expect(files.filter((f) => f.endsWith('.png'))).toEqual([])
  })

  test('the controls it names exist in the template it describes', () => {
    const template = readFileSync(join(ROOT, 'body/index.html'), 'utf8')
    for (const id of ['openGraph', 'profileBtn', 'summaryBtn', 'graphBack', 'cardBack',
      'cardDownload', 'collapseLeft', 'expandLeft', 'collapseRight', 'collapseCentre', 'tlPlayer']) {
      expect(template).toContain(`id="${id}"`)
    }
    // the guide's words for the same things
    for (const word of ['estimated age', 'years remaining', 'the knob', 'the rail', 'the player']) {
      expect(page).toContain(word)
    }
  })

  test('the numbers it states are the page’s own', () => {
    // the anatomy the layer question quotes, and the rail the fold leaves behind
    expect(page).toContain('16.6 MB')
    expect(page).toContain('44-px rail')
    expect(page).toContain('74.5 estimated age')
    expect(page).toContain('8.5 years remaining')
  })

  test('the product page links to it as this page’s guide', () => {
    const landing = readFileSync(join(ROOT, 'index.html'), 'utf8')
    expect(landing).toContain('href="docs/how-to/"')
    expect(landing).toContain('every control, and why')
    // the old label named the science viewer's page, not this one's
    expect(landing).not.toContain('How to read a kg page')
  })
})
