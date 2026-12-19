# Medical Card

What a doctor reads before a visit. Fixed by a standard, not by taste — and the standard is regional,
so the card is built from a **profile pack** the document names.

## The standard we follow

The **International Patient Summary** (ISO 27269, CEN EN 17269; the HL7 FHIR IPS implementation
guide is the machine-readable form of it). Its sections, in the order a reader expects them:

| section | LOINC-ish id in IPS | ours |
|---|---|---|
| Allergies and Intolerances | 48765-2 | **mandatory** |
| Medication Summary | 10160-0 | **mandatory** |
| Problem List | 11450-4 | **mandatory** |
| Immunizations | 11369-6 | required by the IG |
| History of Procedures | 47519-4 | required by the IG |
| Diagnostic Results | 30954-2 | required by the IG |
| Vital Signs | 8716-3 | required by the IG |
| Medical Devices | 46264-8 | required by the IG |
| Social History (smoking, alcohol) | 29762-2 | optional in IPS, **first question at a visit** |
| Plan of Care, Functional Status, Advance Directives, Pregnancy | — | optional |

Three sections are mandatory in the EU reading of IPS — allergies, medication, problem list. A
document that cannot fill them still shows them, saying `not recorded`, because their absence is
itself clinical information.

## Regional profiles

`meta.profile.region` names the pack; the page renders the card in that pack's order and flags that
pack's required fields. Packs live in `card-profiles/<region>.json` and are data, not code.

```json
{
  "id": "ips",
  "name": "International Patient Summary",
  "basis": "ISO 27269 / HL7 FHIR IPS",
  "sections": [
    { "id": "allergies", "title": "Allergies and intolerances", "required": true },
    { "id": "medications", "title": "Medication summary", "required": true },
    { "id": "problems", "title": "Problem list", "required": true },
    { "id": "immunizations", "title": "Immunizations", "required": true },
    { "id": "procedures", "title": "History of procedures", "required": true },
    { "id": "results", "title": "Diagnostic results", "required": true },
    { "id": "vitals", "title": "Vital signs", "required": true },
    { "id": "devices", "title": "Medical devices", "required": true },
    { "id": "social", "title": "Social history", "required": false }
  ]
}
```

`eu` (EEHRxF patient summary) and `us` (US Core) start as copies of `ips` with their own required
list and their own preferred units — mg/dL against mmol/L, °F against °C, dates as `MM/DD/YYYY`
against `DD.MM.YYYY`. The card never reformats the document; a pack may add a display unit beside the
recorded one, and says which is which.

**No region, no guessing.** A document with no `meta.profile.region` renders the `ips` pack and the
card header says `region not recorded — IPS assumed`.

## Mapping: kg/1 node → card section

| node kind | goes to | carries |
|---|---|---|
| `allergy` | allergies | label, `status`, `when.from`, `text` (the reaction, in prose) |
| `medication` | medications | label (dose inside it today), `when.from`/`when.to`, `status`, who started it |
| `condition` | problems | label, `code` (ICD-10 in the demo), `status` (active/resolved), `when.from`/`when.to` |
| `immunization` | immunizations | label, `when`, `clinic` |
| `procedure` | procedures | label, `code`, `when`, the encounter it happened in |
| `observation` | results, and `vitals` when the marker is a vital | `value`+`unit` (or a panel's `values`), `ref_low`/`ref_high`, `flag`, `when` |
| `device` | devices | label, `when.from` (the day its limits began), `link` (the datasheet), `text` (the limits) |
| `encounter` | procedures' context, not its own section | who, where, when |
| `document` | the evidence behind every row; never a section of its own | `publisher`, `address`, `link` |
| `meta.profile` | social history | `smoking`, `alcohol`, `occupation` — none of them recorded today |

A marker is a **vital sign** when its observation's `panel` is one of `haemodynamics`,
`vital-signs`, `vitals`, `anthropometry`, `temperature`, `respiratory`, `pulse`. Every other
observation is a diagnostic result. The document has no `vital` flag and this table does not invent
one: the panel is the only place the distinction can be read from, and `body/lib/card-view.js`
carries that list in one place.

Two readings the page makes rather than the document:

- a **dose** is read out of the medication's label (`Amlodipine 5 mg, once daily` → `5 mg`); a label
  with no dose prints `dose: not recorded` and the gap is named in the missing list;
- a **conventional unit** is printed beside the recorded one only when the pack carries a factor for
  **that substance** — `card-profiles/us.json` holds `{substance: {unit, to, factor}}`, because one
  factor for the unit pair is wrong by construction: mmol/L of glucose is 18.0182 mg/dL while mmol/L
  of cholesterol is 38.67 and of triglycerides 88.57, so a single pair factor printed a glucose of
  8.4 as 324.8. A marker whose substance the pack does not name prints no conversion at all. The
  recorded value is never replaced.

## What this record cannot fill

Read from `kg_demo.json` today (72 nodes after SCRUM-79 gave allergies, immunizations and devices
their own kinds): allergies 1, medications 5, conditions 5, immunizations 3, procedures 2, devices 1,
observations 27 with ranges, encounters 10, documents 18. **No social-history data at all** — smoking,
alcohol and occupation exist nowhere in it, not even in a note's prose. So the card prints eight
sections with rows and one — Social history — saying `not recorded`. That is the correct output: the
missing information is the finding.

## Where the card lives

The notepad control in the page header opens it **in the centre column**, in the same shell as the
record and the profile: the left list and the right panel keep their columns, and only the middle
changes. The card's own two controls sit in that column's header — `← back` (the record the reader
was standing on) and the download. Clicking a row that is a record makes it the current record
everywhere else, which also closes the card. Nothing in the card is an input.

## Missing data is drawn, not hidden

- a required section with no rows prints its title and `not recorded` — never disappears;
- a row that lacks a field prints the field's name and `not recorded` (a medication with no dose, a
  condition with no code, a reaction nobody wrote down);
- the footer lists every gap in one place, and the exported text ends with the same list under
  `MISSING`;
- a region the document names but no pack ships renders IPS and says `no pack for it, IPS assumed` —
  never a silent fallback;
- a value the reader typed nowhere: the page has no inputs (SCRUM-77), so nothing here can be
  "corrected" in the browser.

## The download

The button in the centre header produces the card that is on screen as flat text: Markdown, named as
such in its own third line, links written as their addresses, no controls and nothing that needs a
viewer. The missing list is the last block, under `MISSING`.

## Scenarios

| # | do | expect |
|---|---|---|
| 1 | click the notepad in the header | the card opens in the centre column; the left list and the right panel stay |
| 2 | read the sections | IPS order, all eight populated except Social history, which says `not recorded` |
| 3 | check the medication rows | each with dose and since-date, `not recorded` where the label carries no dose |
| 4 | check the header | `region not recorded — IPS assumed` (the case document names no region) |
| 5 | set `meta.profile.region: "us"` and rebuild | the US pack's order and required list, dates as `MM/DD/YYYY`, mg/dL beside mmol/L |
| 6 | click a linked item inside the card | it becomes the current record everywhere else, and the card closes |
| 7 | download | Markdown, links flattened, every section title present, `MISSING` block last, no `prognos`/`forecast` |
| 8 | count the inputs in the card | zero — reading it is the whole interaction |

Screenshots of the built page: `card-ips.png` (this document, IPS assumed) and `card-us.png` (the same
document with `region: "us"`).
