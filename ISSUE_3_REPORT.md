# Issue 3 — The offline demo offers original records that are missing

**Critical · Source verification · Open**  
Reproduced against the 19 December 2026 build of `dist/demo.html`.

All **21 local references** in the case resolve to missing files. They share **18 distinct paths**, comprising 17 PDFs and one text file. The separate external example.org URL is outside these counts. Readers cannot verify a claim by following the demo's source links.

## Reproduce

From the repository root, run `bun run check:demo`. It reports that the demo is current. Then run the following check against the matching case.

```sh
node <<'JS'
const { existsSync } = require('node:fs')
const { resolve } = require('node:path')
const { nodes } = require('./kg_demo.json')
const links = nodes.map(n => n.link).filter(s => s?.startsWith('sources/'))
const missing = links.filter(s => !existsSync(resolve('dist', s)))
console.log({ references: links.length, missing: missing.length,
              distinctMissing: new Set(missing).size })
JS
```

For example, the March 2012 GP note resolves to `dist/sources/gp-note-2012-03-14.pdf`. Opening the HTML directly or serving the same directory leaves that file missing.

## Why the build passes

`scripts/build-demo.ts` installs the viewer libraries and model assets. Its check compares the generated HTML and model digest without verifying the referenced documents. The source renderers in `body/index.html`, including `linkEl` callers, turn a nonempty path into an actionable link.

## Recommended fix

1. **Create a demo-only source inventory.** Collect references from the case by relative path, retaining every referring node ID. Resolve each path against a dedicated fixture directory. Reject paths outside it. Classify external URLs separately and mark placeholders unavailable.
2. **Provide inspectable fictional evidence.** Author one clearly labelled synthetic document per unique path using the case's dates, values, units and document titles. Reuse shared files. Label generated reconstructions “Illustrative demo record” and avoid calling them original scans. Do not add real patient files or invent missing findings.
3. **Package the sources with the viewer.** Copy the fixtures to `dist/sources/` during `build:demo`. Keep the existing relative paths so the folder works offline. Distribute the folder with its libraries and sources. If distributing a standalone HTML file becomes necessary, embed the fixtures and resolve them locally.
4. **Check the output independently.** Make `check:demo` inspect the built files without repairing them. Verify existence, nonzero size, expected type and equality to the fixture. Report missing paths with all referring IDs. Check any other published case entry point against its own base directory.
5. **Handle genuine gaps explicitly.** Where a document is intentionally unavailable, retain its title, date and provenance, and show “Source unavailable in this demo” without a clickable link. Use explicit availability metadata. Missing files that were declared available must still fail the build check.

## Acceptance tests

- [ ] A clean demo build accounts for all 21 references and 18 distinct local paths. For full provenance coverage, every referenced fixture opens offline. An unavailable label is a fallback and does not count as a verified source.
- [ ] Open the GP note from both referring records and confirm they reach the same document. Verify a lab value and unit against the corresponding case record, and open the text note. All synthetic evidence is visibly labelled.
- [ ] Test from a copied distribution folder with no repository present, both via a local file URL and an HTTP server. No source relies on an absolute developer path.
- [ ] In a temporary build, remove a shared PDF, replace another with an empty file and change a fixture after building. Each case must fail the check with the affected paths and IDs. A clean rebuild restores a passing check.
- [ ] External placeholders never appear as verified offline evidence. Missing optional sources render no dead controls.
