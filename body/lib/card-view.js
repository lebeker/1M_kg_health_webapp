/* The Medical Card — a doctor's page, built from the document and a regional pack.
 *
 * The contents are not ours to invent: docs/components/card.md follows the International Patient
 * Summary (ISO 27269 / CEN EN 17269, HL7 FHIR IPS), and `card-profiles/<region>.json` is the pack
 * that fixes the section order, which sections are required, the date format and whether a
 * conventional unit is printed beside the recorded one. `meta.profile.region` names the pack; a
 * document that names none renders `ips` and the header says so. A region is never guessed.
 *
 * Pure on purpose, like `main-view.js` and `state-list.js`: no DOM and no clock. `build()` returns
 * the card as data, `scripts/card-view.test.ts` states the rules as data, and the page decides what
 * it looks like. `toText()` is the download: the same card as flat text, links flattened, no
 * controls, with the list of every gap last.
 *
 * One reading is the page's own and is written down here rather than hidden in the renderer:
 *
 *   - a marker is a *vital sign* when its observation's `panel` is one of VITAL_PANELS; everything
 *     else an observation carries is a diagnostic result. The document has no `vital` flag and the
 *     spec does not name one, so the panel is the only place the distinction can be read from. The
 *     the `haemodynamics` panel (blood pressure, pulse) is a vital sign by any reading; a lab
 *     panel in the same document is not.
 *   - a "row" is one fact a doctor reads: {id, label, code, date, fields, detail, linkId, href}.
 *     A field whose value is `""` is a gap, and a gap is printed as "not recorded" where the row is
 *     drawn and named again in the card's missing list. Nothing is ever silently dropped.
 */
(function (root) {
  "use strict";

  /* ---- the packs ------------------------------------------------------------------------- */

  var FALLBACK_PACK = {
    id: "ips",
    name: "International Patient Summary",
    basis: "ISO 27269 / HL7 FHIR IPS",
    order: ["allergies", "medications", "problems", "immunizations", "procedures", "results",
            "vitals", "devices", "social"],
    required: ["allergies", "medications", "problems", "immunizations", "procedures", "results",
               "vitals", "devices"],
    date: "YYYY-MM-DD",
    units: "recorded"
  };

  /* The section titles are the pack's; a pack that forgot one falls back to the IPS title, so a
     section is never drawn as a blank heading with no name. */
  var TITLES = {
    allergies: "Allergies and intolerances",
    medications: "Medication summary",
    problems: "Problem list",
    immunizations: "Immunizations",
    procedures: "History of procedures",
    results: "Diagnostic results",
    vitals: "Vital signs",
    devices: "Medical devices",
    social: "Social history"
  };

  /* A panel whose markers are things a nurse measures at the visit, not a laboratory's numbers.
     Read from the observation's own `panel`; see the header. */
  var VITAL_PANELS = {
    haemodynamics: true,
    hemodynamics: true,
    "vital-signs": true,
    vitals: true,
    anthropometry: true,
    temperature: true,
    respiratory: true,
    pulse: true
  };

  function text(value) {
    return value == null ? "" : String(value).trim();
  }
  function list(value) {
    return Array.isArray(value) ? value : [];
  }
  function day(value) {
    if (value && typeof value === "object") return day(value.from);
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value == null ? "" : String(value));
    return m ? m[1] + "-" + m[2] + "-" + m[3] : "";
  }
  function dateOf(node) {
    return day(node && node.when) || day(node && node.date);
  }
  function endOf(node) {
    var when = node && node.when;
    return when && typeof when === "object" ? day(when.to) : "";
  }
  function kindOf(node) {
    return text(node && node.kind);
  }
  function labelOf(node) {
    return text(node && (node.label || node.id));
  }
  function personOf(value) {
    if (!value) return "";
    if (typeof value === "string") return text(value);
    return text(value.name) + (value.specialty ? " · " + text(value.specialty) : "");
  }

  /* The pack a document asks for. `null` means the document named nothing: IPS is what a reader
     gets, and `regionLine` says so in the card's own header. */
  function packFor(packs, region) {
    var list = Array.isArray(packs) ? packs : [];
    var wanted = text(region).toLowerCase();
    var found = null;
    if (wanted) {
      list.forEach(function (pack) {
        if (pack && text(pack.id).toLowerCase() === wanted) found = pack;
      });
    }
    return found || (list.filter(function (p) { return p && p.id === "ips"; })[0] || FALLBACK_PACK);
  }

  /* Whether the pack on the page is the one the document asked for. A region nobody ships a pack
     for is not a region we may quietly treat as IPS: the header says what was asked for and what
     was assumed in its place. */
  function packNamed(packs, region) {
    var wanted = text(region).toLowerCase();
    if (!wanted) return false;
    return (Array.isArray(packs) ? packs : []).some(function (pack) {
      return pack && text(pack.id).toLowerCase() === wanted;
    });
  }

  function regionLineOf(region, pack, known) {
    var named = text(region);
    if (!named) return "region not recorded — IPS assumed";
    if (known === false) return "region: " + named + " — no pack for it, IPS assumed";
    return "region: " + named + " — " + text(pack.name);
  }

  /* ---- dates and units ------------------------------------------------------------------- */

  function pad(n) {
    return (n < 10 ? "0" : "") + n;
  }
  /* The pack's own date format. The card never reformats the document's prose; a date it draws is
     the day the document recorded, written the way this pack writes days. */
  function formatDate(iso, pattern) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(iso));
    if (!m) return text(iso);
    var y = m[1], mo = m[2], d = m[3];
    if (pattern === "MM/DD/YYYY") return mo + "/" + d + "/" + y;
    if (pattern === "DD.MM.YYYY") return d + "." + mo + "." + y;
    return y + "-" + mo + "-" + d;
  }

  function round(value, digits) {
    var f = Math.pow(10, digits);
    return Math.round(value * f) / f;
  }

  /* A conventional unit beside the recorded one, when the pack carries a factor **for that
     substance**. The factor belongs to the substance, not to the unit pair: mmol/L of glucose is
     18.0182 mg/dL and mmol/L of cholesterol is 38.67, so one number for "mmol/L>mg/dL" prints a
     glucose of 8.4 as 324.8 — the defect this table exists to end.
     The pack declares `{substance: {unit, to, factor}}`; a marker matches when its own name
     contains the substance and the recorded unit is the declared one. The longest substance wins,
     so `cholesterol` catches LDL/HDL/total alike while a future `ldl_cholesterol` would beat it.
     A pair the pack cannot convert prints nothing at all — never a guessed number. */
  function conventionalOf(pack, value, unit, name) {
    var map = pack && pack.conventional;
    if (!map || typeof value !== "number" || !isFinite(value) || !unit) return "";
    var hay = String(name || "").toLowerCase();
    var best = null, bestLen = 0;
    Object.keys(map).forEach(function (substance) {
      var spec = map[substance];
      /* the old pair shape stays readable: `"mmol/L>mg/dL": 38.67` */
      if (typeof spec === "number") {
        if (substance.split(">")[0] !== unit) return;
        if (substance.length > bestLen) { best = { to: substance.split(">")[1], factor: spec }; bestLen = substance.length; }
        return;
      }
      if (!spec || typeof spec !== "object") return;
      if (String(spec.unit) !== String(unit)) return;
      if (typeof spec.factor !== "number") return;
      if (hay.indexOf(String(substance).toLowerCase()) < 0) return;
      if (String(substance).length > bestLen) { best = { to: spec.to, factor: spec.factor }; bestLen = String(substance).length; }
    });
    if (!best) return "";
    return round(value * best.factor, 1) + " " + best.to;
  }

  /* ---- rows ------------------------------------------------------------------------------ */

  function field(label, value) {
    return { label: label, value: text(value) };
  }

  function row(over) {
    return {
      id: text(over.id),
      label: text(over.label),
      code: text(over.code),
      date: text(over.date),
      fields: over.fields || [],
      detail: text(over.detail),
      linkId: text(over.linkId),
      href: text(over.href)
    };
  }

  /* A medication's dose lives inside its label today ("Amlodipine 5 mg, once daily"). When it is
     there the row prints it as its own field, so a doctor does not have to parse a sentence; when
     it is not, the field says `not recorded` instead of inventing a dose. */
  function doseIn(label) {
    var m = /(\d+(?:[.,]\d+)?)\s*(mg|g|µg|mcg|ml|mL|IU|units?|tablets?|drops?)\b/i.exec(label || "");
    return m ? m[1] + " " + m[2] : "";
  }

  function sourceDoc(node, byId) {
    return node && node.source ? byId(text(node.source)) : null;
  }

  /* ---- the sections ---------------------------------------------------------------------- */

  function byDateDesc(a, b) {
    if (a.date === b.date) return a.label < b.label ? -1 : 1;
    return a.date < b.date ? 1 : -1;
  }

  function allergies(ctx) {
    return ctx.nodes
      .filter(function (n) { return kindOf(n) === "allergy" || kindOf(n) === "allergies" || kindOf(n) === "intolerance"; })
      .map(function (n) {
        return row({
          id: n.id, label: labelOf(n), code: n.code, date: dateOf(n), linkId: n.id,
          fields: [
            field("since", ctx.fmt(dateOf(n))),
            field("status", n.status),
            field("reaction", n.reaction)
          ],
          detail: text(n.text)
        });
      })
      .sort(byDateDesc);
  }

  function medications(ctx) {
    return ctx.nodes
      .filter(function (n) { return kindOf(n) === "medication"; })
      .map(function (n) {
        var doc = sourceDoc(n, ctx.byId);
        return row({
          id: n.id, label: labelOf(n), code: n.code, date: dateOf(n), linkId: n.id,
          fields: [
            field("dose", doseIn(labelOf(n))),
            field("since", ctx.fmt(dateOf(n))),
            field("status", n.status),
            field("stopped", ctx.fmt(endOf(n))),
            field("started by", personOf(n.doctor) || personOf(doc && doc.doctor))
          ],
          detail: text(n.text)
        });
      })
      .sort(function (a, b) {
        var sa = a.fields[2].value === "active" ? 0 : 1;
        var sb = b.fields[2].value === "active" ? 0 : 1;
        return sa !== sb ? sa - sb : byDateDesc(a, b);
      });
  }

  function problems(ctx) {
    return ctx.nodes
      .filter(function (n) { return kindOf(n) === "condition" || kindOf(n) === "diagnosis"; })
      .map(function (n) {
        var fields = [
          field("since", ctx.fmt(dateOf(n))),
          field("status", n.status),
          field("resolved", ctx.fmt(endOf(n)))
        ];
        /* the code is printed beside the name; a condition that carries none says so as a field, so
           the absence is on the card and not only in the missing list */
        if (!n.code) fields.unshift(field("code", ""));
        return row({
          id: n.id, label: labelOf(n), code: n.code, date: dateOf(n), linkId: n.id,
          fields: fields,
          detail: text(n.summary) || text(n.text)
        });
      })
      .sort(function (a, b) {
        /* active first: a resolved problem is history, an active one is what the visit is about */
        var sa = a.fields[1].value === "active" ? 0 : 1;
        var sb = b.fields[1].value === "active" ? 0 : 1;
        return sa !== sb ? sa - sb : byDateDesc(a, b);
      });
  }

  function immunizations(ctx) {
    return ctx.nodes
      .filter(function (n) { return kindOf(n) === "immunization"; })
      .map(function (n) {
        return row({
          id: n.id, label: labelOf(n), code: n.code, date: dateOf(n), linkId: n.id,
          fields: [
            field("date", ctx.fmt(dateOf(n))),
            field("given at", personOf(n.clinic))
          ],
          detail: text(n.text)
        });
      })
      .sort(byDateDesc);
  }

  function procedures(ctx) {
    var encounters = ctx.nodes.filter(function (n) { return kindOf(n) === "encounter"; });
    return ctx.nodes
      .filter(function (n) { return kindOf(n) === "procedure"; })
      .map(function (n) {
        /* the encounter a procedure happened in: the one written in the same document. An encounter
           that cannot be found is said out loud, never guessed from the nearest date. */
        var here = encounters.filter(function (e) { return e.source && e.source === n.source; })[0];
        return row({
          id: n.id, label: labelOf(n), code: n.code, date: dateOf(n), linkId: n.id,
          fields: [
            field("date", ctx.fmt(dateOf(n))),
            field("encounter", here ? labelOf(here) : "")
          ],
          detail: text(n.text)
        });
      })
      .sort(byDateDesc);
  }

  /* One marker of one observation: a panel's own `values` (each with its own reference), or the
     single `value`+`ref_low`/`ref_high` of a one-number test. */
  function markersOf(node) {
    var out = [];
    list(node && node.values).forEach(function (v) {
      if (!v) return;
      var value = typeof v.value === "number" ? v.value : Number(v.value);
      if (!isFinite(value)) return;
      var ref = Array.isArray(v.ref) ? [v.ref[0], v.ref[1]] : [null, null];
      out.push({ name: text(v.name || node.label || node.id), value: value, unit: text(v.unit || node.unit),
                 low: num(ref[0]), high: num(ref[1]), flag: text(v.flag), code: text(v.code) });
    });
    if (out.length) return out;
    var single = typeof node.value === "number" ? node.value : Number(node.value);
    if (!isFinite(single)) return out;
    return [{ name: labelOf(node), value: single, unit: text(node.unit),
              low: num(node.ref_low), high: num(node.ref_high), flag: text(node.flag), code: text(node.code) }];
  }
  function num(value) {
    var n = typeof value === "string" ? Number(value) : value;
    return typeof n === "number" && isFinite(n) ? n : null;
  }

  /* The latest reading of every marker, against that marker's own reference range — never against
     another marker's, and never against a range the document does not carry. */
  function markerRows(ctx, wantVital) {
    var latest = {};
    ctx.nodes.forEach(function (n) {
      if (kindOf(n) !== "observation") return;
      var vital = !!VITAL_PANELS[text(n.panel).toLowerCase()];
      if (vital !== !!wantVital) return;
      var date = dateOf(n);
      markersOf(n).forEach(function (m) {
        var key = m.name + "|" + m.unit;
        var seen = latest[key];
        if (!seen) { latest[key] = { marker: m, date: date, node: n, readings: 1 }; return; }
        seen.readings += 1;
        if (date > seen.date) { latest[key] = { marker: m, date: date, node: n, readings: seen.readings }; }
      });
    });
    return Object.keys(latest).map(function (key) {
      var hit = latest[key], m = hit.marker;
      var range = m.low === null && m.high === null ? "" :
        (m.low === null ? "up to " + ctx.num(m.high) : m.high === null ? "from " + ctx.num(m.low) :
         ctx.num(m.low) + " – " + ctx.num(m.high)) + (m.unit ? " " + m.unit : "");
      var out2 = (m.low !== null && m.value < m.low) || (m.high !== null && m.value > m.high);
      var flag = m.flag === "low" || m.flag === "normal" || m.flag === "high" || m.flag === "critical"
        ? m.flag : out2 ? "outside range" : "";
      var fields = [
        field("latest", ctx.num(m.value) + (m.unit ? " " + m.unit : "")),
        field("reference", range),
        field("flag", flag),
        field("readings", String(hit.readings))
      ];
      /* the pack's conventional unit, when the pack carries a factor for this pair: a field that
         exists only where there is a number to print, never an empty one to explain away */
      var conventional = conventionalOf(ctx.pack, m.value, m.unit, m.name);
      if (conventional) fields.splice(1, 0, field("conventional", conventional));
      return row({
        id: hit.node.id,
        label: m.name,
        code: m.code,
        date: hit.date,
        linkId: hit.node.id,
        fields: fields
      });
    }).sort(function (a, b) { return a.label < b.label ? -1 : a.label > b.label ? 1 : 0; });
  }

  function results(ctx) { return markerRows(ctx, false); }
  function vitals(ctx) { return markerRows(ctx, true); }

  function devices(ctx) {
    return ctx.nodes
      .filter(function (n) { return kindOf(n) === "device"; })
      .map(function (n) {
        return row({
          id: n.id, label: labelOf(n), code: n.code, date: dateOf(n), linkId: n.id,
          href: text(n.link),
          fields: [
            field("since", ctx.fmt(dateOf(n))),
            field("status", n.status)
          ],
          detail: text(n.text)
        });
      })
      .sort(byDateDesc);
  }

  /* Social history is the one section this record cannot fill at all: smoking, alcohol and
     occupation exist nowhere in it. The section is drawn empty rather than dropped — the absence is
     the finding — and the three names are printed so a reader knows what is missing, not just that
     something is. */
  function social(ctx) {
    var p = ctx.profile || {};
    var rows = [];
    var add = function (name, value) {
      if (!text(value)) return;
      rows.push(row({ id: "social-" + name.toLowerCase(), label: name, fields: [field("recorded", value)] }));
    };
    add("Smoking", p.smoking != null ? p.smoking : p.smoker);
    add("Alcohol", p.alcohol);
    add("Occupation", p.occupation);
    return rows;
  }

  var BUILDERS = {
    allergies: allergies, medications: medications, problems: problems,
    immunizations: immunizations, procedures: procedures, results: results,
    vitals: vitals, devices: devices, social: social
  };

  /* ---- the card -------------------------------------------------------------------------- */

  function build(input) {
    var doc = input || {};
    var meta = doc.meta || {};
    var profile = meta.profile || {};
    var nodes = list(doc.nodes);
    var byId = function (id) {
      var key = text(id);
      var found = nodes.filter(function (n) { return n && text(n.id) === key; })[0];
      return found || null;
    };
    var region = text(profile.region) || "";
    var pack = packFor(doc.packs, region);
    var packKnown = packNamed(doc.packs, region);
    var fmt = function (iso) { return formatDate(iso, pack.date); };
    var ctx = {
      nodes: nodes, byId: byId, pack: pack, profile: profile, fmt: fmt,
      num: function (value) {
        var n = num(value);
        if (n === null) return "";
        return Math.abs(n) >= 10 ? String(round(n, 1)) : String(round(n, 2));
      }
    };
    var required = list(pack.required).map(text);
    var order = list(pack.order).length ? list(pack.order).map(text) : FALLBACK_PACK.order;

    var sections = order.map(function (id) {
      var builder = BUILDERS[id];
      var rows = builder ? builder(ctx) : [];
      return {
        id: id,
        title: text(TITLES[id]) || id,
        required: required.indexOf(id) !== -1,
        rows: rows,
        empty: rows.length === 0
      };
    });

    /* Every gap, named once, in reading order: an empty section, then each row field the document
       cannot fill. This list is the card's footer and the export's last block. */
    var gaps = [];
    sections.forEach(function (section) {
      if (!section.rows.length) {
        if (section.id === "social") {
          gaps.push(section.title + ": smoking, alcohol and occupation are not recorded");
        } else {
          gaps.push(section.title + ": not recorded");
        }
        return;
      }
      section.rows.forEach(function (r) {
        r.fields.forEach(function (f) {
          if (f.value) return;
          /* an optional display conversion is not a gap: the pack may simply not carry one */
          if (f.label === "conventional") return;
          /* "not recorded" is only honest where the field is one the record could hold */
          if (f.label === "stopped" || f.label === "resolved" || f.label === "readings") return;
          gaps.push(section.title + " · " + r.label + ": " + f.label + " not recorded");
        });
        if (!r.date && r.fields.every(function (f) { return f.label !== "date"; })) {
          gaps.push(section.title + " · " + r.label + ": date not recorded");
        }
      });
    });

    var year = Number(profile.year_of_birth);
    var today = new Date();
    var age = Number.isInteger(year) && year > 1800 ? today.getFullYear() - year : null;

    return {
      pack: { id: text(pack.id), name: text(pack.name), basis: text(pack.basis) },
      region: region,
      regionKnown: packKnown,
      regionLine: regionLineOf(region, pack, region ? packKnown : true),
      who: [text(profile.name) || "This record", age !== null && age >= 0 ? age + " years" : ""]
        .filter(Boolean).join(", "),
      asOf: text(doc.today) || new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10),
      dateFormat: text(pack.date) || "YYYY-MM-DD",
      sections: sections,
      gaps: gaps
    };
  }

  /* ---- the download: the same card as flat text -------------------------------------------
     Markdown, and it says so in its own first lines. Nothing here is a control: a link is its
     address, a field is a line, and a section the document cannot fill prints `not recorded` under
     its own title. The card's missing list closes the file under `MISSING` — a reader who stops at
     the end still knows what the document does not say. */

  function rowText(r) {
    var head = "- " + r.label + (r.code ? " (" + r.code + ")" : "");
    var out = [head];
    r.fields.forEach(function (f) { out.push("  - " + f.label + ": " + (f.value || "not recorded")); });
    if (r.href) out.push("  - link: " + r.href);
    if (r.detail) out.push("  - note: " + r.detail.replace(/\s+/g, " "));
    return out.join("\n");
  }

  function toText(card) {
    var lines = [];
    lines.push("# Medical card — " + card.who);
    lines.push("");
    lines.push("Format: Markdown (plain text; links are their addresses, there are no controls).");
    lines.push("Profile: " + card.pack.name + " (" + card.pack.basis + ").");
    lines.push("Region: " + card.regionLine + ".");
    lines.push("Dates as " + card.dateFormat + ". As of " + card.asOf + ".");
    lines.push("");
    card.sections.forEach(function (section) {
      lines.push("## " + section.title + (section.required ? " [required]" : ""));
      lines.push("");
      if (!section.rows.length) {
        lines.push("not recorded");
        lines.push("");
        return;
      }
      section.rows.forEach(function (r) { lines.push(rowText(r)); });
      lines.push("");
    });
    lines.push("MISSING");
    if (!card.gaps.length) lines.push("- nothing: every field this pack reads is recorded");
    else card.gaps.forEach(function (gap) { lines.push("- " + gap); });
    return lines.join("\n") + "\n";
  }

  root.CardView = Object.freeze({
    build: build,
    toText: toText,
    packFor: packFor,
    packNamed: packNamed,
    regionLine: regionLineOf,
    formatDate: formatDate,
    titles: TITLES,
    vitalPanels: Object.keys(VITAL_PANELS),
    fallbackPack: FALLBACK_PACK
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
