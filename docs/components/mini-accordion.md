# Mini-accordion

A container that shows **two components in one row**, each able to take a short or a wide form, with exactly
one wide at a time. It is generic: the Forecast section is its first user, not its definition.

## The thing it is not

It is **not** the panel's collapse. The panel's collapse (the chevron, the rail, `layoutColumns()`) decides
whether the whole right column is 26 px of numbers or 423 px of content, and stays the single authority for
that. A mini-accordion lives **inside** an already-expanded panel and divides that panel's own width. Two
layout systems that both claim to size a region is the defect this component exists to avoid repeating.

## State

```
slots: [{ id, title, short: <node>, wide: <node> }]   // two of them here
state: which slot id is wide, or none
```

- Default: `slot 1` wide, `slot 2` short.
- Click a short slot's header → that slot becomes wide, the other short.
- Click the wide slot's header → both short.
- The icon button in each header does the same thing as the header click, for people who cannot aim.

## Geometry

- Both slots are always in **one row**, `display:flex`, `align-items:stretch`, gap from the panel's own
  spacing token. Short gets `flex: 0 0 var(--acc-short)` (a square, sized from the row height), wide gets
  `flex: 1 1 auto`.
- **The outer width never changes** when the state changes; only the split moves. A panel that grows when
  you click a slot is a bug: assert `getBoundingClientRect().width` on the section before and after.
- No width transition. An animated slot is measured mid-animation and the numbers come out wrong.
- Heights: the row's height is the taller slot's content height, not a fixed px value, so a wide chart and a
  wide number stack give the same row height as each other.

## Access

- The slot header is a `<button>` with `aria-expanded`.
- The short form of each slot keeps its **title and its headline fact**, so a 120 px square still says what it
  is about. A slot that collapses to an unlabelled shape is unreadable.
- Keyboard: Enter/Space toggles the focused slot.

## Scenarios a reviewer runs

1. At 1280 px the section's outer width is identical in all three states: slot 1 wide, slot 2 wide, both short.
2. The short slot's header is a real tab stop and toggles on Enter.
3. Collapsing the whole right panel removes the accordion entirely; the rail shows the panel's own numbers,
   not a miniaturised accordion.
4. With the panel at its narrowest expanded width (~300 px) both slots stay in one row and neither overflows.
