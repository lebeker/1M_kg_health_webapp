/* One traversal of the document's advice edges, shared by the right panel and the centre summary.
 *
 * ISSUE_2: the same screen said "nothing was planned in this period" while the panel beside it
 * listed nine recommendations. The panel followed the document's `advised` edges; the summary
 * counted only nodes of kind `prediction` and `decision`, and the case expresses advice through
 * edges. Two readers of one document must not disagree about whether advice exists, so they now
 * run this one function instead of each keeping its own copy of the rule.
 *
 * It reads only what the document holds: an edge labelled `advised` or `recommended`, the date of
 * the record that carries the advice (`from`), and the target (`to`). Every occurrence is kept —
 * a target advised in two years is two events, and a later repeat must not erase the earlier
 * year's entry. Which occurrence a view shows is the view's decision, not this function's.
 */
(function (root) {
  "use strict";

  var RELATIONS = { advised: true, recommended: true };

  function text(value) {
    return value == null ? "" : String(value).trim();
  }
  function day(value) {
    if (value && typeof value === "object") value = value.from;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value == null ? "" : String(value));
    return m ? m[1] + "-" + m[2] + "-" + m[3] : "";
  }
  function dateOf(node) {
    return day(node && node.when) || day(node && node.date);
  }

  /* Every advice occurrence in the document, oldest first.
   *
   * `options.limit` — a cutoff date: an advice dated after it is not yet known (the panel's
   *   "as of", the summary's period end, or today).
   * `options.from` / `options.to` — a period applied to the **advice date**, not to the target's
   *   own date: an annual report carries the advice issued in that year.
   *
   * A malformed edge (no date, unknown id on either end, a relation that is not advice) is
   * skipped rather than guessed at. */
  function occurrences(nodes, edges, byId, options) {
    var opts = options || {};
    var lookup = typeof byId === "function" ? byId : function () { return null; };
    var limit = text(opts.limit);
    var from = text(opts.from);
    var to = text(opts.to);
    var out = [];
    (edges || []).forEach(function (edge) {
      if (!edge) return;
      if (!RELATIONS[text(edge.label)]) return;
      var by = lookup(edge.from);
      var target = lookup(edge.to);
      if (!by || !target) return;
      var on = dateOf(by);
      if (!on) return;
      if (limit && on > limit) return;
      if (from && on < from) return;
      if (to && on > to) return;
      out.push({ targetId: text(target.id), target: target, advisedOn: on, by: by, byId: text(by.id) });
    });
    out.sort(function (a, b) {
      if (a.advisedOn !== b.advisedOn) return a.advisedOn < b.advisedOn ? -1 : 1;
      return a.targetId < b.targetId ? -1 : a.targetId > b.targetId ? 1 : 0;
    });
    return out;
  }

  /* One row per target, carrying its latest occurrence at or before the cutoff — the panel's
   * snapshot rule. All occurrences stay available through `occurrences()` for the year views. */
  function latest(occurrencesList) {
    var byTarget = {}, order = [];
    (occurrencesList || []).forEach(function (hit) {
      if (!hit) return;
      var current = byTarget[hit.targetId];
      if (!current) order.push(hit.targetId);
      if (!current || hit.advisedOn > current.advisedOn) byTarget[hit.targetId] = hit;
    });
    return order.map(function (id) { return byTarget[id]; });
  }

  var api = { occurrences: occurrences, latest: latest, dateOf: dateOf, day: day };
  root.KGAdvice = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
