# Health map

A `kg/1-health` document is the facts of a medical history — labs, diagnoses, visits, drugs, each
with its date and its source. **This repository is how those facts look:** a life you can stand on
a date in, a column that says what was known then, a centre that shows the record in full, and an
estimate that carries its basis and its reason.

It is the renderer half of the [`kg` skill](https://github.com/lebeker/1M_kg_skill). The skill sits
with a person and writes `kg.json`; nothing here invents a fact, and the demo it ships is a fixture,
not somebody's history.

| | |
|---|---|
| **The product page** — what the case asks, what it carries, what it exposed | <https://lebeker.github.io/1M_kg_health_webapp/> |
| **Live case** — the app itself, nothing to install | <https://lebeker.github.io/1M_kg_health_webapp/case.html> |
| **Single file** — the whole app in one HTML, offline | `bun run build:demo` → `dist/demo.html` (21 MB; the anatomy is inlined, so it opens from `file://`) |
| **The graph view** — every node and edge of the document, in 3D | the **open graph** button, top left; `dist/graph.html` |

## Look at it first

The root page explains the app and embeds it; `case.html` is the app on its own. It opens on **today** with the latest record in the centre and nothing to click.
Scrub the ruler at the top and all three columns follow the date: in 2012 the record is a
blood-pressure diary and two clinic visits, and the forecast has not yet met diabetes.

Everything below is computed from `kg_demo.json` when the page loads — no API, no server:

- **Estimate** — `74.5 · estimated age`, `8.5 years remaining`, from the person's own row of the UN
  WPP 2024 table (Ukraine, male, `e0 68.87 · e65 13.93`), fitted to both anchors.
- **What moves it** — six strategies, each priced as *the page with it, minus the page without it*:
  background −1.6, hypertension −0.6, untreated LDL −0.4, diabetes −1.3, post-polypectomy
  surveillance **+0.3**, kidney disease (the unconfirmed "what if") −2.1. Switch Background off and
  the page reads 76.0, with the footer saying `1 of 6 off · 1.6 yr higher than with everything on`.
- **The record** — 19 documents, each with a paper trail: every `link` in the document resolves to a
  fixture in [`sources/`](sources) that opens from the page, labelled as synthetic.
- **The card** — the whole file as a medical card, read-only, in conventional units beside the SI
  values the labs printed (`8.4 mmol/L → 151.4 mg/dL`, `2.0 → 177.1`, `139 g/L → 13.9 g/dL`).
- **The graph** — 80 nodes and 87 edges in 3D, with the organ layer as anatomy the document's
  `organ` fields address; edges keep their relation (`derived_from`, `tracks`, `treated_by`,
  `advised`).

## The case

`kg_demo.json` is one invented patient: a Ukrainian man, born 1961, twenty years of records from a
2006 check-up to a 2026 cardiology note. **80 nodes, 87 edges** — 19 documents, 27 observations, 10
encounters, 6 conditions, 5 medications, 2 procedures, 3 immunizations, a hearing aid, an allergy,
and 6 prognoses. Every fact names the document it came from; the document names the file.

It says what it is: the sources are generated from the document by `bun scripts/make-sources.ts`,
and each one opens with *ILLUSTRATIVE DEMO RECORD. Synthetic, invented for this case. Not a real
medical document.*

## The model, in one page

The forecast is not a score. It is a survival curve for the person's own group, and the number is
the **age at death** the curve implies from the age they are standing on.

- **Two anchors, not one.** The table publishes `e0` and `e65`; fitting only `e0` lets the constant
  hazard absorb the gap and flattens the curve — which is how a page ends up promising sixteen more
  years to a man of 65 while killing 44 % of his cohort first. Both numbers are fitted, so the
  family has to pass through the age the reader is at.
- **A ratio starts at the diagnosis**, never at birth — otherwise the page prices years the patient
  has already outlived.
- **An effect is a difference of two complete pages**, at the same date, age, region and sex, with
  every other switch held. Switching a row off moves the estimate by exactly minus that number.
- **The footer is two scenarios**, not a sum of rows: *everything on* minus *as it stands*. The
  factors interact, and one of them pays back more than it costs.
- **A strategy that has not started is not in the number** — it is drawn, marked *not active on this
  date*, and left out of both scenarios.
- **The basis is on screen**: `UA · male · UN WPP 2024, 2019 estimates, medium variant` beside the
  estimate, and the derivation in [`docs/components/prognosis.md`](docs/components/prognosis.md).

What it refuses to do is in [`docs/PRODUCT.md`](docs/PRODUCT.md): no diagnosis, no treatment advice,
no number without a source, nothing generated presented as confirmed.

## Run it

```bash
bun install
bun run build:demo          # dist/demo.html — open it directly, no server needed
bun run dev                 # the graph view on the dev server, /graph.html (`/` is the case page)
python3 -m http.server 8770 --bind 127.0.0.1   # then http://127.0.0.1:8770/body/
bun run verify              # lint, types, current pages, unit, contract, branch rule, split regression
```

The body page has no runtime build step and no network. `body/index.html` is the template: it
carries the `#kg-graph` placeholder and nothing else. Open it over a local server rather than
`file://` — the 3D layer loads `models/*.glb` when, and only when, the reader asks for it.

| command | output | why |
|---|---|---|
| `bun run build` | `dist/graph.html` (~2 MB) + `dist/demo.html` + `case.html` | what the skill ships, plus the case page |
| `bun run build:demo` | `dist/demo.html` + `dist/lib/` + `dist/sources/` | the case page alone, from `kg_demo.json` |
| `bun run build:case` | `case.html` at the root | the published case page; the root explainer is not generated |
| `bun run build:multi` | `dist-multi/` | what a hosted app serves; 3D is fetched on demand |

## The published site

Pages serves this repository from `main` at its root, and never publishes `dist/`. There are two
pages, and they are different things:

- <https://lebeker.github.io/1M_kg_health_webapp/> — **the explainer**: what the case asks, what the
  document carries, what was checked, what it exposed, what every control does, with the app
  embedded in it and one click from full screen. Hand-written, never generated (`index.html`).
- <https://lebeker.github.io/1M_kg_health_webapp/case.html> — **the case**: the artifact built from
  `body/index.html` and `kg_demo.json`, with one `<base href="body/">` because it addresses its
  assets relatively and they live there. It draws the case with no interaction and stores nothing.

The science viewer's landing page is the model: a product page whose case is one part of it, not an
app with a README as its only explanation. `bun run build:case` writes `case.html` and nothing else,
and `bun run check:case` fails if it is stale. Both are wired into `bun run verify` and CI. The
template stays empty: the case exists as one document (`kg_demo.json`) and one generated page —
never as code in the template a reader's own document is rendered from.

## The graph view

A graph answers "what connects to what"; a health question usually wants "what is true on this
date", which the three columns answer better. So the graph is a tool behind a button, never the home
screen: it opens read-only — no create, no connect, no delete — and back returns to the date you
were reading. The rules and the evidence are in [`docs/GRAPH-VIEW.md`](docs/GRAPH-VIEW.md).

One representation, three renderers:

```
kg/1 JSON  ──toKg()──▶  { graph: Graph (graphology), meta }  ──┬─▶ sigma          (2D, WebGL)
                                                               └─▶ adapters/forceGraph.ts ─▶ 3d-force-graph (3D)
```

`kg.graph` is a **graphology** instance and the only graph state anything reads. `src/kg.ts` builds
it from the document and fills node colours from `meta.colors` (hash-coloured per `kind` for
anything unspecified). `src/adapters/forceGraph.ts` turns the same graph into the `{ nodes, links }`
shape 3d-force-graph wants — fresh objects every call, because 3d-force-graph mutates its input in
place (it swaps `source`/`target` strings for node references and writes `x`/`y`/`z` back onto
nodes). Passing it the live graph would corrupt the shared data layer. `z` carries hierarchy when
the document has `level`; otherwise it is 0 and the layout arranges depth itself.

`vite-plugin-singlefile` sets `codeSplitting: false` (Rollup's `inlineDynamicImports`), so **lazy
loading and single-file output cannot coexist in one build** — it is one or the other. `build:multi`
splits the 3D chunk (`3d-force-graph-*.js`, 1.39 MB) and does not fetch it until the 3D button is
pressed; in the single-file build everything is present but 3D still only *executes* when opened.

## The document, and the file the page carries

A page opened from `file://` **cannot** `fetch()` a sidecar JSON file — the browser blocks it. So the
document is inlined:

```html
<script id="kg-graph" type="application/json">__KG_GRAPH__</script>
```

The build output keeps that element and that placeholder verbatim; whatever produces the final page
replaces the text and changes nothing else. Opening the file with the placeholder still in place
draws an empty graph and logs no errors. The documents beside the graph travel the same way:

```html
<script id="kg-docs" type="application/json">__KG_DOCS__</script>
```

It is a map of `docs/<file>` → text; `meta.docs` gives each one its title and role.

The contract — kinds, dates, sources, the rules the app enforces — is in
[`docs/DATA-CONTRACT.md`](docs/DATA-CONTRACT.md) and [`check/`](check), the validator the skill runs
too: a document the skill calls conformant and the app rejects is a bug in both.

## Repository map

```
body/            the app: index.html (the template), lib/ (prognosis, right panel, card, advice), models/
src/             the graph view: kg.ts (graphology), adapters/forceGraph.ts, styles
kg_demo.json     the case document — one invented patient, twenty years
sources/         the case's paper trail, generated from the document (18 files, labelled synthetic)
check/           the app's own validator and schema
skills/          what this app hands to `kg`: markers→PDF, markers→FHIR, add-prediction
app.json         what this app is for, what it needs, which kinds and edges a graph for it uses
docs/            the long forms: PRODUCT, ARCHITECTURE, DATA-CONTRACT, GRAPH-VIEW, SOURCES, RELEASE
scripts/         build, validators, tests, the source generator, bundling into a skill repo
```

## Tests pin the claims, not the pixels

808 tests, no mock of the thing under test. The ones worth knowing about:

- `scripts/prognosis-effects.test.ts` — a row and the headline are one measurement (1e-6); the
  reference is the reader's own row whatever is switched off; a future factor cannot move an earlier
  date; the curve stays bounded and non-increasing.
- `scripts/panel-collapse.test.ts` — the graph's layers fold is the graph's: leaving the graph gives
  the dashboard its records list back, at full width, with the rows and the rail intact.
- `scripts/nav.test.ts` — every one of the 80 nodes has somewhere to land: 55 timeline rows, 19
  document pages, 6 prediction pages, zero dead ends; an unsupported kind moves nothing.
- `scripts/page-storage.test.ts` — opening the built page writes nothing into storage: someone
  else's labs appearing in your record is the one failure this product cannot survive.
- `scripts/published-case.test.ts` — the published page is the template plus the document plus one
  `<base>`, byte for byte, or it fails.
- `scripts/demo-sources.test.ts` — every reference resolves, is non-empty, and is byte-identical to
  its fixture; a failure names every record that points at the path.
- `bun run check:demo` — the same, against the built artifact.

## Landing it in a skill

```bash
bun run build
node scripts/bundle.mjs /path/to/skill-repo
```

Copies `dist/graph.html` to `<skill-repo>/assets/viewer.html`, `app.json` to
`assets/viewer.app.json`, and writes `assets/viewer.version` (repo, commit, build time, where to
fetch a newer one). The files are **copied, not symlinked**: a skill repo has to work from a clone,
on its own, with no build step and no reference back here.

The single-file demo is published as a release asset, so a skill can install it without node:

```bash
python3 scripts/kg.py fetch-app health-viewer     # in the kg skill
```

## Skills this app hands to `kg`

`app.json` → `requires.skills` names them, and `skills/` holds them:

| skill | writes? | what it does |
|---|---|---|
| `markers-to-pdf` | no | every marker of the main view — value, reference, flag, date, source — as one paginated card |
| `markers-to-fhir` | no | the same markers as an HL7 FHIR R4 bundle, with the mapping and its limits documented |
| `add-prediction` | yes | one PubMed paper → its ratio and interval → a cohort check → a `prediction` node and a `projected` edge, both left `confirmed: false` |

A skill that ships code carries it twice — the `.py` in `skills/<name>/scripts/` and a verbatim block
inside `SKILL.md`, because a skill arrives as one file. `bun scripts/skills.ts --embed` refreshes the
block and `scripts/skills.test.ts` fails when the two disagree. The long forms are
[`docs/EXPORT.md`](docs/EXPORT.md) and [`docs/ADD-PREDICTION.md`](docs/ADD-PREDICTION.md).

## Publishing a new build

```bash
bun run build:local && bun run release
```

`release` writes the artifact to a `dist` branch (git plumbing, never a checked-out orphan branch)
and tags it `viewer-v<version>`: an immutable URL, one `curl`, no node and no bun for whoever wants
the viewer. A fix gets a new version — the old tag keeps serving exactly what it served. The rules —
what travels in the artefact, how the version is bumped, what the model set is and is not — are in
[`docs/RELEASE.md`](docs/RELEASE.md).

## Using the same bundle as an MCP-App

The bundle is host-agnostic. To render it inside an AI app, serve this exact file as an MCP resource
at a `ui://` URI with mime `text/html;profile=mcp-app` and have the tool advertise
`_meta.ui.resourceUri`; the host fetches it and renders it in a sandboxed iframe, and the page talks
to the host over postMessage via `@modelcontextprotocol/ext-apps`. No change to the HTML.

## Licences and attribution

Three kinds of material, three licences:

- **the code** — `src/`, `scripts/`, `body/`, `skills/`, the docs — **MIT**, © 2026 Denis Tatarenko
  (`LICENSE`).
- **the anatomy** — the GLB layers exported from the Z-Anatomy atlas, based in part on BodyParts3D
  by the Database Center for Life Science — **CC BY-SA 4.0**. Share-alike travels with the models
  and with anything derived from them.
- **the female body surface** — the Blender Studio / Wikimedia scan — **CC0 1.0**.

[`NOTICE.md`](NOTICE.md) is the path-by-path map and carries the credits that have to travel with a
redistribution; the full texts are in [`LICENSES/`](LICENSES/). The published viewer artefact is code
only and contains no models.

## Provenance

This repository began as a copy of the science viewer (`kg-viewer` 0.0.54) plus a standalone
three.js page for the body. The science viewer's own two worked cases — a drug overview and a field
survey — are still published from `docs/lynkuet/` and `docs/catmap/` and describe that product, not
this one; the parent repository is
[`lebeker/1M_kg_sciense-kg_webapp`](https://github.com/lebeker/1M_kg_sciense-kg_webapp).
