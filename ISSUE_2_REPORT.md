# Issue 2 — The generated summary says nothing was planned despite nine recommendations

**Critical · Record interpretation · Open**  
Reproduced with the 19 December 2026 demo build and Andrei's fictional record.

The same screen can say “nothing was planned in this period” and list nine recommendations. The generated summary also says “nothing held” and “nothing was dropped” when it has no recorded judgment. A reader cannot tell which actions have evidence of follow-up.

## Reproduce

Select the generated Today summary at 2026-12-19. Compare the centre column with the recommendations panel. To reproduce without the UI, pass the same case nodes, edges, ID lookup and date to `MainView.summaryOf` for a generated Today row and `RightPanel.adviceAt` for that day.

| Output | Observed |
|---|---|
| Planned | 0 |
| Done | 44 entries sorted by label |
| Held / dropped | Both empty, rendered as definitive negatives |
| Recommendations | 9 distinct targets |

In `body/lib/main-view.js`, `summaryOf` counts only prediction and decision nodes as plans. The case expresses advice through edges. In `body/lib/right-panel.js`, `adviceAt` follows edges labelled `advised` or `recommended`. The rendering in `body/index.html` turns absent judgments into negative claims.

## Recommended fix

1. **Share the recommendation lookup.** Extract the dated edge traversal behind `adviceAt` into a common pure function. Preserve encounter ID, advice date, target ID, source and recorded event date. Both views already receive nodes, edges and an ID lookup. Keep all occurrences until after period filtering, then choose the latest per target for the snapshot.
2. **Apply the period to the advice date.** For an annual report include advice issued in that year. Limit evidence to the earlier of the period end and the selected cutoff. Keep earlier outstanding items in a separate carry-over section if shown. Preserve stored summaries and explicit decisions. Deduplicate by stable IDs.
3. **Pair each recommendation with evidence.** Display the advice date, action and dated evidence together. A recorded medication start supports “started”. It cannot establish continued adherence. A test before the advice supports “prior result available”. A missing follow-up supports “no later evidence recorded”. Require explicit evidence for cancellation, failure or completion.
4. **Separate unrelated history.** Lead with recommendations and unresolved items. Place the remaining events in chronological order under a collapsible history so repeated lab names do not dominate the summary.
5. **Replace categorical empty states.** Use “No recommendations recorded for this period” only after checking both nodes and edges. Omit unassessed held/dropped sections or show one neutral “Outcome not documented” message.

## Acceptance tests

Add case-backed coverage to `scripts/main-view.test.ts` and `scripts/right-panel.test.ts`. Check IDs and dates as well as counts.

- [ ] Today on 2026-12-19 shows the same nine recommendation targets as the panel. The historical event list remains available. No unsupported adherence or failure claims appear.
- [ ] On 2021-04-08 metformin appears as advised. Its 2021-04-15 start is absent until that date. Afterward the summary can say “Started 15 Apr 2021”.
- [ ] The 2026-11-19 visit points to lipids recorded on 2026-10-21 and eGFR recorded on 2026-11-12. Neither counts as follow-up performed after that visit. Show both dates.
- [ ] The 2024 annual summary includes the February empagliflozin advice and excludes the 2026 visit. A later repeat recommendation for the same target cannot erase the earlier year's entry.
- [ ] Cover an empty case, a missing target, duplicate edges, explicit decision nodes and a stored summary. Preserve authored conclusions exactly.
