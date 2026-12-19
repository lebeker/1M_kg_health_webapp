# The demo's paper trail

Every record in the case names the document it came from, and the page turns that name into a
click. For a long time the click went nowhere: **twenty-one references, eighteen distinct files,
all missing** (ISSUE_3). A medical page whose every "source" is a dead end is worse than one
without links — the reader assumes the scan said what the page says.

## Where the files live

| path | what it is |
|---|---|
| `sources/*.pdf`, `sources/*.txt` | the fixtures, authored from `kg_demo.json` by `bun scripts/make-sources.ts` |
| `dist/sources/` | the copy `build:demo` ships; `dist/demo.html` links `sources/…` and resolves beside itself |
| `../sources/` in `index.html`, `case.html` | the published address: its `<base>` is `body/`, so one step up is the site root, where the same fixtures are served |

One set of files, two addresses. The published copy rewrites only the `sources/` prefix of each
`link`/`scan` in the inlined document (`withPublishedLinks` in `scripts/build-case.ts`); the demo
artifact keeps the plain path. Nothing else differs between the two pages.

The fixtures sit outside `body/` on purpose: no file under `body/` may name one use case
(`scripts/template-contract.test.ts`). A fixture that says "demo record" inside the template's own
asset tree would be exactly that.

## What is in them, and what is not

Each fixture carries the case's own title, date, provider and the values the document's records
hold — and **the first line says what it is**:

> ILLUSTRATIVE DEMO RECORD. Synthetic, invented for this case. Not a real medical document.

No real patient, no real clinician, no invented findings, no extra conclusions. The generator reads
the document; it never adds to it. A reference with no recorded values (an audiology report whose
measurements are not in the case) gets its heading and its label and nothing else — an empty
section would be an invention dressed as evidence.

## The check

`bun run check:demo` compares the built HTML **and** the paper trail:

- every local reference is present in `dist/sources/`;
- non-empty, with the suffix its path promises, and `%PDF` where it promises a PDF;
- byte-identical to the fixture it was copied from — a file edited after the build fails, which a
  name check cannot see;
- a failure names the paths **and every record that points at it**, because a shared note has more
  than one referrer (`gp-note-2012-03-14.pdf` is cited by the document and by the hypertension
  diagnosis).

`bun scripts/make-sources.ts --check` does the same for the fixtures themselves against
`kg_demo.json`, so a document that gains a link fails before the demo is built.

## Scenarios

| # | do this | expect |
|---|---|---|
| 1 | open `dist/demo.html` from the file system, open the 2012 GP note | the PDF opens; its first line says ILLUSTRATIVE DEMO RECORD |
| 2 | open the same note from the hypertension diagnosis | the same file, same bytes |
| 3 | serve the repository root and open `index.html`, then the 2026 cardiology note | it resolves to `/sources/…pdf`, `200`, `application/pdf` |
| 4 | delete one file from `dist/sources/` and run `bun run check:demo` | non-zero, naming the path and both referring records |
| 5 | copy `dist/` somewhere else with no repository around it, open `demo.html` | every source still opens: the paths are relative and the files ship with the page |
