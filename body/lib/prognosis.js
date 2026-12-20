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
    /* The grid is whole years, but a reader is never exactly on one: at 65.6 the old code dropped
       the whole 65 bucket and lost a full year of life — 13.9 became 12.9 with no change in the
       curve. Integrate from the whole year and take the fraction already lived off the end. */
    var a0 = Math.floor(num(fromAge) === null ? 0 : num(fromAge));
    var frac = (num(fromAge) === null ? 0 : num(fromAge)) - a0;
    var s0 = 1;
    curve.forEach(function (p) { if (p.age === a0) s0 = p.s > 0 ? p.s : 1; });
    var sum = 0;
    curve.forEach(function (p) { if (p.age >= a0) sum += p.s; });
    return Math.max(0, sum / s0 - frac);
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
    /* A row is either one number (life expectancy at birth, the older shape) or the pair the table
       now publishes: e0 and e65. The pair is what makes the age profile right — see calibrate2. */
    function rowOf(r) {
      if (!leTable) return { e0: leValue, e65: null };
      var row = leTable[r] || leTable.world || null;
      var v = row ? row[sex] : null;
      if (v && typeof v === "object") return { e0: num(v.e0), e65: num(v.e65) };
      var one = num(v);
      return { e0: one === null ? leValue : one, e65: null };
    }
    var rowUser = rowOf(region);
    var rowWorld = rowOf("world");
    var e0User = rowUser.e0, e65User = rowUser.e65;
    var e0World = rowWorld.e0, e65World = rowWorld.e65;
    var baseOff = !!disabled[String(base.id)];

    /* Calibration. One scalar is not enough, and pretending otherwise is how this page came to
       promise sixteen more years to a Ukrainian man of 65 while killing 44 % of his cohort before
       they reached it: fitting e0 alone lets the constant hazard absorb the whole gap, which flattens
       the curve. The table publishes e0 AND e65, so the same two-parameter family is fitted to both:
       A is Makeham's constant (the flat part) and B the old-age scale. For each B, A is solved to hit
       e0; then B is moved until the years left at 65 match the table. Two anchors, two unknowns. */
    function levelCurve(A, B) {
      return survival(function (age) { return A + B * Math.exp(g.c * (age - g.x0)); }, {});
    }
    function solveA(B, e0) {
      var lo = 1e-9, hi = 2;
      for (var i = 0; i < 80; i++) {
        var mid = Math.sqrt(lo * hi);
        if (lifeExpectancy(levelCurve(mid, B)) > e0) lo = mid; else hi = mid;
      }
      return Math.sqrt(lo * hi);
    }
    function calibrate2(e0, e65) {
      /* a document that publishes only e0 keeps the old single-anchor fit */
      if (num(e65) === null) {
        var k = solveA(g.b, e0);
        return { single: true, k: k, A: 0, B: 0 };
      }
      var lo = 1e-6, hi = 0.5;
      for (var i = 0; i < 70; i++) {
        var mid = Math.sqrt(lo * hi);
        var A = solveA(mid, e0);
        /* a steeper old age leaves fewer years at 65: when it still leaves too many, B must grow */
        if (remaining(levelCurve(A, mid), 65) > e65) lo = mid; else hi = mid;
      }
      var B = Math.sqrt(lo * hi);
      return { single: false, k: null, A: solveA(B, e0), B: B };
    }
    var calUser = calibrate2(e0User, e65User);
    var calWorld = calibrate2(e0World, e65World);
    /* the curve the panel draws: the person's own group, or the general trend when they switch it off */
    var cal = baseOff ? calWorld : calUser;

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

    function hazardWith(list, which) {
      var c = which || cal;
      return function (age) {
        var h = c.single
          ? c.k * (g.a + g.b * Math.exp(g.c * (age - g.x0)))
          : c.A + c.B * Math.exp(g.c * (age - g.x0));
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
    function curveFor(list, which) {
      var c = survival(hazardWith(list, which), {});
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
    /* The same page with every strategy on: the only honest way to say what the switches are
       withholding. The list footer used to add the marginal effects, which is arithmetic that has
       no answer when the factors interact. */
    /* ISSUE_1: a strategy that has not started on the date being read is not in today's number and
       is not in the "every switch on" number either — counting it there would withhold years the
       page never charged. */
    var allOn = live.concat(skipped).filter(function (m) { return m !== base; });
    /* ISSUE_1: the reference is the page with every switch on, at the reader's own calibration.
       `curveFor` defaults to `cal`, which is the world row while Background is off — so the
       reference inherited the very switch it was meant to measure, and the footer reported zero.
       The current headline keeps the selected calibration; only the reference is pinned. */
    var yearsAllOn = yearsOf(curveFor(allOn, calUser));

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
        delta = yearsOf(curveFor(live, calUser)) - yearsOf(curveFor(live, calWorld));
      } else {
        /* ISSUE_1: the row's effect is the on/off difference of **the same number the headline
           prints** — the age at the date being read, with every other switch as it is. Before this,
           the row was priced from birth while the headline was conditional on the age reached, so
           the two disagreed and a factor with a negative row could still lower the forecast when
           switched off. One measure, one scenario, one sign. */
        var inLive = live.indexOf(s) >= 0;
        var withoutList = live.filter(function (m) { return String(m.id) !== self; });
        var withList = inLive ? live : withoutList.concat([s]);
        /* a future factor has no current effect: the row says "not active on this date" instead of
           printing a number the reader could add to today's estimate */
        delta = s.pending ? null : yearsOf(curveFor(withList)) - yearsOf(curveFor(withoutList));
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
      yearsAllOn: yearsAllOn,
      curve: curve,
      maxAge: MAX_AGE,
      groups: groups,
      /* which group the applied curve was calibrated to, and the default it falls back to */
      group: { region: region, sex: sex, e0: e0User, e65: e65User, e0World: e0World, e65World: e65World,
               fallback: baseOff, rows: leTable },
      strategies: strategies.length,
      live: live.length,
      age: num(opts.age)
    };
  }

  /* ISSUE_1: one helper for the pair a switch moves between. `on` is the page with this strategy
     included and every other switch as the reader left it; `off` is the same page with it withdrawn;
     `effect` is `on − off`, the number the row prints and the amount a click changes the headline
     by. Both scenarios share the curve builder, the calibration and `yearsOf`, so they cannot drift
     apart — which is exactly how the row and the headline disagreed before. */
  function scenarios(nodes, asOf, options) {
    var opts = options || {};
    var id = opts.strategy == null ? null : String(opts.strategy);
    var base = Object.assign({}, opts.disabled || {});
    if (id) delete base[id];
    var on = evaluate(nodes, asOf, Object.assign({}, opts, { disabled: base }));
    if (!id) return { on: on, off: on, effect: 0 };
    var offMap = Object.assign({}, base);
    offMap[id] = true;
    var off = evaluate(nodes, asOf, Object.assign({}, opts, { disabled: offMap }));
    var effect = on && off && on.available && off.available ? on.years - off.years : null;
    return { on: on, off: off, effect: effect };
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
    scenarios: scenarios,
    survival: survival,
    lifeExpectancy: lifeExpectancy,
    remaining: remaining,
    MAX_AGE: MAX_AGE
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
