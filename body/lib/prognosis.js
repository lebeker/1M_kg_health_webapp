/*
 * The prognosis engine: what the forecast number and its curve are computed from.
 *
 * A prognosis is a survival curve S(x) — the chance of being alive at age x — and everything the
 * panel shows falls out of it: the expected age at death, the curve's own shape, and how much each
 * declared strategy moves the number. `f(x) = S(x-1) - S(x)` is the distribution over the year of
 * death; the panel draws S, never the hazard, because a reader asks "how long", not "what is my
 * instantaneous risk".
 *
 * The template holds no medical knowledge. Every number comes from `prognosis` nodes in the
 * document: a strategy file names its form, its parameters and its source, and the engine only
 * evaluates what it is given. A form with no parameters contributes exactly 1 and says so.
 *
 *   form: "background"  role: "base"     Gompertz–Makeham, calibrated to the document's own
 *                                        life-expectancy table, so the page cannot invent a
 *                                        baseline the file did not publish.
 *   form: "multiplier"  combine: "multiply"  one hazard ratio applied for every year a matching
 *                                        condition exists on the as-of date (a chronic thing earns
 *                                        a slope, not a hump).
 *   form: "mixture"     combine: "mixture"   a weighted second path with a window: the cancer
 *                                        picture — a share `1-c` that fails in the first years and
 *                                        a share `c` that carries on at a raised background.
 *   form: "shift"       combine: "replace"   a declared offset in years, for a strategy that only
 *                                        ever claimed "about five years".
 */
(function (root) {
  "use strict";

  function num(v) {
    var n = typeof v === "number" ? v : parseFloat(v);
    return isFinite(n) ? n : null;
  }

  /* a date in this document is either "2012-03-14" or {from, to}: an interval starts on its `from`
     day, and String({from:...}) is "[object Object]" — which compares as later than any date, so an
     unread interval silently drops the condition it belongs to */
  function dayOf(value) {
    if (value && typeof value === "object") value = value.from;
    var m = /^(\d{4}-\d{2}-\d{2})/.exec(value == null ? "" : String(value));
    return m ? m[1] : "";
  }

  function strategyNodes(nodes) {
    return (nodes || []).filter(function (n) {
      return n && n.kind === "prognosis";
    });
  }

  /* Makeham's constant, plus a Gompertz slope expressed in years of age. Defaults are the shape of
     a modern low-mortality population; the level is calibrated per document below, so the defaults
     never decide the answer — they only decide how sharply risk rises with age. */
  function gompertz(params) {
    var p = params || {};
    return {
      a: num(p.a) === null ? 0.0006 : num(p.a),
      b: num(p.b) === null ? 0.00003 : num(p.b),
      c: num(p.c) === null ? 0.087 : num(p.c),
      x0: num(p.x0) === null ? 30 : num(p.x0)
    };
  }

  /* Survival under a hazard, integrated on a one-year grid: S(x+1) = S(x)·exp(-∫h). One year is the
     resolution the reader can use — months of it change nothing on a 40-year axis. */
  var MAX_AGE = 110;
  function survival(hazard, ctx) {
    var out = [];
    var s = 1;
    for (var age = 0; age <= MAX_AGE; age++) {
      out.push({ age: age, s: s });
      s *= Math.exp(-hazard(age, ctx) * 1);
      if (s < 1e-9) s = 0;
    }
    out.push({ age: MAX_AGE + 1, s: 0 });
    return out;
  }

  /* Expected age at death from a curve, from birth: Σ S(x). The number the panel prints. */
  function lifeExpectancy(curve) {
    var sum = 0;
    for (var i = 0; i < curve.length - 1; i++) sum += curve[i].s;
    return sum;
  }

  /* The same, read from an age already reached: conditional survival. A person alive at 65 is not
     owed the years a newborn was. */
  function remaining(curve, fromAge) {
    var at = null;
    curve.forEach(function (p) {
      if (p.age <= fromAge) at = p;
    });
    var s0 = at && at.s > 0 ? at.s : 1;
    var sum = 0;
    curve.forEach(function (p) {
      if (p.age >= fromAge) sum += p.s / s0;
    });
    return sum;
  }

  /* Every multiplier that is live on this date: a condition counts from the day the document says
     it began, not from today, so the same file tells a different story at 2019 and at 2026. */
  function multiplierAt(nodes, asOf, spec, byId) {
    var params = spec.params || {};
    var applies = params.applies_to || {};
    var kinds = applies.kinds || [];
    var ids = applies.ids || [];
    var labels = applies.labels || [];
    var hit = null;
    (nodes || []).forEach(function (n) {
      if (!n) return;
      var at = dayOf(n.when);
      if (!at) return;
      if (asOf && at > asOf) return;
      var kindOk = kinds.indexOf(n.kind) >= 0;
      var idOk = ids.indexOf(String(n.id)) >= 0;
      var labelOk = labels.some(function (needle) {
        return String(n.label || "").toLowerCase().indexOf(String(needle).toLowerCase()) >= 0;
      });
      /* every criterion the strategy declares has to hold, not one of them: `kinds: [condition]`
         alone would let a blood-pressure ratio ride every condition in the file */
      var declared = kinds.length + ids.length + labels.length;
      var all = (!kinds.length || kindOk) && (!ids.length || idOk) && (!labels.length || labelOk);
      if (!declared || !all) return;
      /* the earliest match, not the first in array order: a document is a list, and the answer
         must not depend on how the skill happened to order it */
      if (!hit || at < hit.when) hit = { node: n, when: at };
    });
    return hit;
  }

  /* The whole model at one date. Ordered so the reader can see which path came from where:
     background first (it is the base), then multipliers, then mixtures. */
  function evaluate(nodes, asOf, ctx) {
    var opts = ctx || {};
    var disabled = opts.disabled || {};
    var byId = opts.byId;
    var strategies = strategyNodes(nodes);
    var base = strategies.filter(function (s) { return (s.role || s.form) === "base" || s.form === "background"; })[0] || null;
    var leValue = num(opts.baseline) === null ? 76 : num(opts.baseline);
    if (!base) {
      return { available: false, years: null, curve: [], groups: [], strategies: strategies.length,
               reason: "the document declares no prognosis: there is no curve to draw" };
    }

    var g = gompertz(base.params);
    /* The base is a GROUP of people, never "everybody". The document may publish a small table of
       life expectancy at birth by region and sex; the applied curve takes the row the reader falls
       into, and the world row is the default trend — so switching the person's own curve off leaves
       a general one behind instead of a population with no mortality. */
    var leTable = (base.params && base.params.life_expectancy) || null;
    var sex = String(opts.sex || "male") === "female" ? "female" : "male";
    var region = String(opts.region || "world");
    function e0of(r) {
      if (!leTable) return leValue;
      var row = leTable[r] || leTable.world || null;
      var v = row ? num(row[sex]) : null;
      return v === null ? leValue : v;
    }
    var e0User = e0of(region);
    var e0World = e0of("world");
    var baseOff = !!disabled[String(base.id)];

    /* Calibration: one scalar on the hazard so that the curve's own expectation equals the published
       life expectancy of that group. Bisect on the log of the scale — monotone, bounded, and it
       cannot land on a negative hazard. */
    function calibrate(target) {
      var lo = -4, hi = 6;
      for (var i = 0; i < 60; i++) {
        var mid = (lo + hi) / 2;
        var k = Math.exp(mid);
        var probe = survival(function (age) { return k * (g.a + g.b * Math.exp(g.c * (age - g.x0))); }, {});
        /* more hazard means fewer years: when the probe lives longer than the table says, the scale
           has to grow, so the search moves up, not down */
        if (lifeExpectancy(probe) > target) lo = mid; else hi = mid;
      }
      return Math.exp((lo + hi) / 2);
    }
    var scaleUser = calibrate(e0User);
    var scaleWorld = calibrate(e0World);
    /* the curve the panel draws: the person's own group, or the general trend when they switch it off */
    var scale = baseOff ? scaleWorld : scaleUser;

    /* Each strategy is a factor on the hazard. Disabled strategies are skipped, never deleted: the
       recomputation is the app's own view state and writes nothing to the document. */
    var live = [];
    var skipped = [];
    var pending = [];
    strategies.forEach(function (s) {
      var id = String(s.id);
      if (s === base) return;
      var entry = null;
      if (s.form === "multiplier") {
        var hit = multiplierAt(nodes, asOf, s, byId);
        /* a prediction whose diagnosis has not happened yet is not gone: it is a line of the list
           that has not started. Look the same thing up on an open horizon so the row can still say
           what it will cost, and flag it — the list draws it paled, and it is not in today's number */
        var later = hit ? null : multiplierAt(nodes, "9999-12-31", s, byId);
        if (!hit && !later) return;
        var anchor = hit || later;
        var hr = num((s.params || {}).hr);
        if (hr === null || hr <= 0) return;
        /* the ratio starts on the day the condition started, not at birth: applying a chronic
           hazard to the years before the diagnosis is how a page ends up promising a death the
           patient has already outlived */
        entry = { id: id, label: String(s.label || id), form: "multiplier", hr: hr, from: anchor.when,
                  fromAge: opts.birth ? (Date.parse(anchor.when) - Date.parse(String(opts.birth).slice(0, 10))) / (365.25 * 864e5) : 0,
                  source: s.source || "", node: anchor.node, pending: !hit };
      } else if (s.form === "shift") {
        var years = num((s.params || {}).years);
        if (years === null) return;
        entry = { id: id, label: String(s.label || id), form: "shift", years: years, from: String(s.when || "").slice(0, 10),
                  source: s.source || "", node: null,
                  pending: !!(s.when && String(s.when).slice(0, 10) > asOf) };
      } else if (s.form === "mixture") {
        var p = s.params || {};
        var cured = num(p.cured);
        var window = p.window || {};
        var fromYears = num(window.from) === null ? 0 : num(window.from);
        var toYears = num(window.to) === null ? 5 : num(window.to);
        var peak = num(p.excess) === null ? 1 : num(p.excess);
        if (cured === null) return;
        entry = { id: id, label: String(s.label || id), form: "mixture", cured: cured, from: fromYears,
                  to: toYears, excess: peak, from_date: String(s.when || "").slice(0, 10),
                  source: s.source || "", node: null,
                  /* the age the window opens at, read off the event's own date */
                  anchorAge: (opts.birth && s.when)
                    ? (Date.parse(String(s.when).slice(0, 10)) - Date.parse(String(opts.birth).slice(0, 10))) / (365.25 * 864e5)
                    : null,
                  /* a mixture that starts after the date being read has not started either: the
                     polypectomy of 2023 cannot shape a curve read in 2016, and the row must be
                     paled there exactly like a ratio whose diagnosis has not happened */
                  pending: !!(s.when && String(s.when).slice(0, 10) > asOf) };
      }
      if (!entry) return;
      /* A switched-off strategy leaves the arithmetic but not the list: the reader has to be able to
         see what they switched off and switch it back on. It is carried here, flagged, and priced
         as "what switching it on would do". A strategy whose diagnosis has not happened yet is the
         same shape of thing — carried, flagged, priced, and kept out of today's number. */
      if (entry.pending) {
        /* switched off AND not started is a real state: the row must be able to say both */
        if (disabled[id]) entry.off = true;
        pending.push(entry);
      }
      else if (disabled[id]) { entry.off = true; skipped.push(entry); }
      else live.push(entry);
    });

    var anchorAge = null;
    if (base.anchor === "onset" && base.when) {
      /* an onset-anchored path starts its clock on its own date; the age at that date is the
         reader's, so the caller passes it in unless the document carries it */
      anchorAge = num(opts.onsetAge);
    }

    function hazardWith(list, k) {
      var s = k == null ? scale : k;
      return function (age) {
        var h = s * (g.a + g.b * Math.exp(g.c * (age - g.x0)));
        list.forEach(function (m) {
          if (m.form !== "multiplier") return;
          if (age < m.fromAge) return;
          h *= m.hr;
        });
        return h;
      };
    }

    /* One curve builder for every question the page asks: the hazard carries the ratios, and the
       mixtures ride on top of it. A mixture that never reached the curve was priced but not counted,
       which is how the colorectal row could claim +0.1 year for something that costs life. */
    function curveFor(list, k) {
      var c = survival(hazardWith(list, k), {});
      list.forEach(function (m) { if (m.form === "mixture") c = withinWindow(m, c, asOf, opts); });
      return c;
    }

    var curve = curveFor(live);
    /* The number is read from the age the reader is on, not from birth: a person alive at 65 is not
       owed the years a newborn was, and a curve calibrated to 66.9 at birth must not print "62" for
       somebody standing at 65. Same measure for every price below, so a row and the page agree. */
    function yearsOf(c) {
      var a = num(opts.age);
      return a === null ? lifeExpectancy(c) : a + remaining(c, a);
    }
    var years = yearsOf(curve);

    /* What each strategy is worth, measured the only honest way: the same page with it and without
       it. The difference is the same quantity in every state — on, off, or not started yet — so a
       click never changes the number on the row, and the page and the list cannot disagree. */
    var groups = [];
    [base].concat(live).concat(skipped).concat(pending).forEach(function (s) {
      var self = String(s.id);
      var off = s === base ? baseOff : !!s.off;
      var delta = 0;
      if (s === base) {
        /* what the person's own group is worth against the world row: the same page with the
           general trend instead of theirs. Never zero, never a dead knob. */
        /* priced the same way the row is printed whatever the switch says: his group against the
           trend behind it, from birth — a claim's price must not collapse to zero when it is off */
        delta = lifeExpectancy(curveFor(live, scaleUser)) - lifeExpectancy(curveFor(live, scaleWorld));
      } else {
        var withoutList = live.filter(function (m) { return String(m.id) !== self; });
        var withList = withoutList.concat([s]);
        /* what the claim does to the curve over a whole life — the same measure in the list and on
           the page, and the same in every switch position */
        delta = lifeExpectancy(curveFor(withList)) - lifeExpectancy(curveFor(withoutList));
      }
      groups.push({
        id: self,
        label: String(s.label || self),
        form: String(s.form || "background"),
        source: String(s.source || ""),
        from: String(s.when || s.from || s.from_date || "").slice(0, 10),
        /* the signed effect, not a magnitude: this page minus the same page without the strategy.
           A multiplied hazard can only take years, so a risk always reads negative here — the plus
           sign is reserved for a strategy that gives time back (a treatment, a surveillance path). */
        delta: delta,
        disabled: off,
        /* it has not started on the date being read: listed and priced, out of today's number */
        pending: !!s.pending,
        /* what the strategy rides, when it rides something: the condition a ratio is applied to.
           The list draws it as the row's lever, and the page draws it as the first input. */
        input: s.node ? String(s.node.id) : "",
        hr: s.form === "multiplier" ? num(s.hr) : null,
        window: s.form === "mixture" ? { from: s.from, to: s.to, cured: s.cured, excess: s.excess } : null
      });
    });

    return {
      available: true,
      years: years,
      curve: curve,
      maxAge: MAX_AGE,
      groups: groups,
      /* which group the applied curve was calibrated to, and the default it falls back to */
      group: { region: region, sex: sex, e0: e0User, e0World: e0World, fallback: baseOff,
               rows: leTable },
      strategies: strategies.length,
      live: live.length,
      age: num(opts.age)
    };
  }

  /* A mixture's own curve: `1-c` of the path dies along the window's excess hazard, `c` carries on.
     Only used for the per-strategy attribution, so the number a reader sees on the row is the same
     arithmetic that produced the total. */
  function withinWindow(spec, curve, asOf, opts) {
    if (!spec || spec.form !== "mixture") return curve;
    /* the window starts where the EVENT started, not where the reader stands. Using the reader's age
       put the hump immediately after today on every date, so a polypectomy performed in 2023 threw
       its bump straight ahead of 2026 and wandered with the timeline. */
    var startAge = spec.anchorAge != null ? spec.anchorAge
      : (num(opts.age) === null ? 0 : num(opts.age));
    var out = curve.map(function (p) {
      if (p.age < startAge + spec.from) return p;
      if (p.age > startAge + spec.to) return p;
      var t = (p.age - startAge - spec.from) / Math.max(1, spec.to - spec.from);
      var shape = Math.exp(-Math.pow((t - 0.4) / 0.35, 2));   /* the hump, not a step */
      return { age: p.age, s: p.s * (1 - (1 - spec.cured) * shape * spec.excess) };
    });
    return out;
  }

  root.Prognosis = Object.freeze({
    strategies: strategyNodes,
    evaluate: evaluate,
    survival: survival,
    lifeExpectancy: lifeExpectancy,
    remaining: remaining,
    MAX_AGE: MAX_AGE
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
