# record list — the left column

**What it is.** Every record in the document, once, newest first, grouped by year: a summary row
computed at launch, one row per stored node, and one row per year that has records. It is the index
the reader scans and the place a selection is marked.

**What it is not.** It is not the whole document: a row opens the record in the centre, where the
record's own layout does the rest. Nothing here is editable, filterable by hand, or saved.

## the list follows the current item

When a **stored** record is current, the list narrows to the records **connected to it without
passing a `summary` node** — one breadth-first walk over the document's own edges. Selecting a
generated row (today, a year) is the general view and shows all of them again, so one control serves
both intentions: *what is this about* and *what do I have*.

While a stored record is current, the narrowed list offers no generated row at all — today and the
eleven year summaries are hidden by the same filter, so *show everything* is the only way back to them.

Why the walk skips summaries: a summary is the connector that touches every thread by construction, so
a path through one says nothing about the relation of two records. Why it does **not** skip documents:
a document is evidence, not a wildcard — a cardiologist's conclusion about blood pressure belongs to
the hypertension story and stays in it.

Measured on the case document (72 nodes, 80 edges, 66 rows):

| current | rows shown | what they are |
|---|---|---|
| `Colonoscopy with polypectomy` | **3 of 66** | the procedure, the blood count before it, the endoscopy visit |
| `Hypertension, stage 1` | **37 of 66** | the whole cardiometabolic cluster: lipids, creatinine, HbA1c, the four medications, the cardiology visits |
| `today summary` | 66 of 66 | no scope note; the list is the document |

The scope note states the count and the rule, and carries one link back: *show everything*.
The count is the honest part — a reader who sees `3 of 66` knows the list is filtered, which is the
difference between a helpful narrowing and a page that appears to have lost data.

## two defects worth keeping written down

1. **A row is a grid, and `display:grid` beats the `[hidden]` attribute.** Setting `el.hidden` left
   all 66 rows painted while the DOM claimed three: the page looked unfiltered while every probe of
   the attribute said it worked. The filter sets `style.display` inline and never trusts the attribute.
2. **The count must be taken from what is painted, not from the property.** Same trap from the other
   side — `rows.filter(r => !r.hidden)` counted a filtered list as filtered when the reader could
   still see every row. Verification reads `getComputedStyle(el).display`, or looks at the pixels.

## scenarios

| # | do this | expect |
|---|---|---|
| 1 | open the page, click `today summary` | no scope note; all 66 rows; centre shows the summary |
| 2 | open `Colonoscopy with polypectomy` | note reads `3 of 66`; three rows, all 2023; no year header left dangling |
| 3 | open `Hypertension, stage 1` | note reads `37 of 66`; the colonoscopy is **not** in the list |
| 4 | click *show everything* in the note | all rows return, the note disappears, the centre is the today summary |
| 5 | open `Hypertension, stage 1`, then click `Metformin 1000 mg…` in the narrowed list | the list re-scopes to the new record (`37 of 66`); no year row is offered — the narrowing hides all 11 |
| 6 | click *show everything*, then the year row `2019: 9 records` | the list is the whole document, and the year row gives the annual summary |
| 7 | click *collapse the records list* | the column keeps its plate and the centre widens; collapsing is not closing |
