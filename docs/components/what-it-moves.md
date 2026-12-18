# What it moves (panel section 21)

The list that explains the number above it, and the only place a reader can switch a strategy off to see what
it was worth.

## Structure

```
group  = a prognosis node            (title, form badge, certainty, sources)
  child = what that prognosis keys on (a condition, or a profile property)
```

Groups are ordered by their contribution: the strategy that moves the median most, first. Inside a group the
children are the nodes the strategy's `applies_to` matched, each with its own delta.

| row | shows |
|---|---|
| group header | name, form (`trend` / `condition` / `threat`), certainty as a percentage, count of papers, a toggle |
| group summary | **−1.8 y median**, **−4 % ten-year survival** — computed, never typed |
| child row | the condition or property, its own delta, a toggle |
| child evidence | the analysis or document that put it there, one line, clickable |

## Toggles

- A group toggle removes that prognosis from the forecast: the curve changes, both numbers change, and every
  delta below it is recomputed against the new total. This is **view state** — nothing is written to the
  document, and a reload restores everything.
- A child toggle removes one input from one group: disabling *HbA1c 6.6 %* under the diabetes strategy
  recomputes that strategy with the remaining inputs and says so in the group's line ("1 of 3 inputs off").
- Toggling the only `base` group off leaves no baseline; the panel then names the default table it fell back
  to, rather than showing an empty chart.
- Two `base` groups cannot both be on. The second one's toggle is disabled with a title explaining why.

## Removing a prognosis for good

Deletion is a document write, and only the skill writes the document. The panel therefore offers a
**copyable instruction** in the group's overflow menu:

> drop prognosis `colon-recurrence` from my record

Pressing it copies that sentence and says so. The page does not pretend to have deleted anything.

## Unsourced entries

A group whose `evidence` is `asserted` carries a marker in its header and one sentence in its body: *"no
scientific evidence backs this — it is your own belief"*. It stays toggleable and it is excluded from every
export.

## Scenarios a reviewer runs

1. With three groups the order matches the size of each group's effect on the median.
2. Toggling the largest group changes the wide number in section 20 by the delta printed beside that group.
3. Toggling it back restores the number to the byte-identical value it had before.
4. A child toggle leaves the other children's deltas unchanged and updates the group's own line.
5. The remove item copies text; nothing in the DOM changes except the confirmation.
6. A record with no prognosis shows one line — "no forecast strategy in this record" — and no empty rows.
