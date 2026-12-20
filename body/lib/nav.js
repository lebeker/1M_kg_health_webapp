/* Where "open this node" lands, decided from the node before the page moves.
 *
 * ISSUE_4 A: the graph's action was `selectDate(day, id)` for all 80 nodes. The timeline's rows are
 * dated records only — `StateList.events` keeps source documents and prognoses out on purpose — so
 * with an explicit id `currentRow()` searched a list they were never in, found nothing, and the
 * centre printed "no record on this date". 25 of 80 nodes (every document, every prognosis) ended
 * there, without a JS error: the page simply had nothing to draw.
 *
 * The rule is one table, and every door uses it (the graph's button, the card's links, the linked
 * items):
 *
 *   a timeline row            -> that row's own date and id
 *   a prognosis               -> its prediction page, the reader's date untouched
 *   a document                -> its document page, on its own date
 *   anything else             -> nothing moves; the caller says why
 *
 * It reads the node and the rows it is given, nothing else, so it can be exercised against the
 * whole case file without a browser.
 */
(function (root) {
  "use strict";

  function day(value) {
    if (value && typeof value === "object") value = value.from || value.at;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value == null ? "" : String(value));
    return m ? m[1] + "-" + m[2] + "-" + m[3] : "";
  }
  function dateOf(node) {
    return day(node && node.when) || day(node && node.date);
  }
  function destination(node, rows) {
    if (!node || node.id == null) return { kind: "none", id: "", why: "no such node" };
    var id = String(node.id);
    var kind = String(node.kind || "");
    var row = null;
    (rows || []).forEach(function (r) {
      if (r && String(r.id) === id) row = r;
    });
    if (row) return { kind: "row", id: id, date: day(row.date) || dateOf(node) };
    if (kind === "prognosis") return { kind: "page", id: id, view: "prediction", date: dateOf(node) };
    if (kind === "document") return { kind: "page", id: id, view: "document", date: dateOf(node) };
    return {
      kind: "none", id: id, date: dateOf(node),
      why: "this " + (kind || "node") + " has no page of its own in this view"
    };
  }

  var api = { destination: destination, dateOf: dateOf, day: day };
  root.KGNav = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
