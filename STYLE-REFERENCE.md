# STYLE-REFERENCE — measured from row.representclo.com

Every number here was read from the live reference in a real Chrome with
`getComputedStyle`, not estimated from a screenshot. Pages measured:
`/` (home), `/collections/launches`, `/products/represent-owners-club-hoodie-black`,
at 1440 and 390 wide.

HOMEN keeps its own logo, photography and words. The numbers below replace the
type, spacing and chrome around them. Fonts: the reference ships **STKBureau**
(300/400/500/600/700 + italics) and **baudot** for the wordmark. Those are
licensed faces we do not have and will not copy, so HOMEN keeps its own faces
(Inter Tight for UI text, Archivo for display, JetBrains Mono for labels) at the
reference's exact sizes, weights, letter-spacing and line-heights.

## Type scale

The reference's UI is small. There is no display type anywhere in the store UI.

| Role | Size | Weight | Line-height | Letter-spacing | Transform |
|---|---|---|---|---|---|
| Base / body | 12px | 400 | 16px | 0.1333px | none |
| Product name, nav, labels | 12px | 500 | 16px | 0.1333px | none |
| Product title (PDP h1) | 12px | 500 | 18px | 0.1333px | none |
| Section label ("Sizing & Fit", "Colour", "Size") | 12px | 700 | 16px | 0.1333px | none |
| Page title ("Launches", collection h1) | 16px | 500 | 24px | 0.1333px | none |
| Largest UI type (menu panel headings) | 22px | 500 | 32px | -0.4px | none |
| Micro (sale flag, count) | 11px | 400 | 16px | 0.1333px | none |
| Meta (review count, badges) | 10px | 400 | 14px | 0.1333px | none |
| Price | 12px | 400 | 16px | 0.1333px | uppercase |
| Button label | 12px | 500 | 16px | normal | uppercase |

Identical at 1440 and 390. Nothing in the type scale is fluid; the reference
does not use clamp() for UI text.

## Neutrals

| Token | Value | Where |
|---|---|---|
| Page | `#ffffff` | body |
| Ink | `#000000` | text |
| Tile / image ground | `#f7f7f7` | product media, size chips |
| Hairline | `#e5e7eb` | dividers, borders |
| Muted text | `#767676` | compare price, counts, meta |
| Sale / alert | `#ae0200` | sale flags, struck prices |

Radius: 0 on buttons and cards, 2px on size chips only. No shadows anywhere.

## Header

- Height **46px**, `position: fixed`, transparent over a hero, white when solid.
- Type 12px/400; nav links 12px, padding 12px.
- Three-part grid: left links, centred wordmark, right links + icons.
- Icons 16px, 24px hit area, 12px from the right edge.
- Side padding 24px at 1440 (12px at 390).
- No ticker, no announcement bar above it.

## Container and spacing

- No max-width cap: the store is full-bleed.
- Side padding **24px** at 1440 (title row, filter rail, toolbar, footer).
- Product grid is full-bleed, **edge to edge**, gaps **1px** at 1440 and **2px** at 390.
- Section start: 16px below the header (`margin-top: 16px` under a 46px header).
- Collection title row: 16px title + 12px count, then the quick-filter rail.
- Quick-filter chips: 12px, `padding: 8px 0`, 24px gap, active = weight 500.
- Toolbar row (density + filter/sort): height 49px, `padding: 0 24px`, 20px gap.
- Footer: 12px uppercase, 387px tall at 1440.

## Grid and cards (collection)

| | 1440 | 390 |
|---|---|---|
| Columns | 4 | 2 |
| Card width | 359px | 194px |
| Gap | 1px | 2px |
| Media ratio (w/h) | 0.75 (3:4 portrait) | 0.75 |
| Media height | 479px | 259px |

Card anatomy: media with `background:#f7f7f7`; "SALE" top-left 11px/400 red;
bookmark icon top-right; "50% OFF" bottom-left red 11px; "+" quick-add bottom-right;
footer `padding: 16px 14px 0`; name 12px/500 left, price right (compare struck in
muted, current 12px/400); second line colour name + "+15 Colors" 12px muted;
swatch row of 8-10px dots, 16px gap.

## Buttons and controls

- Primary (ADD TO CART): full width of the column, **height 52px**, black fill,
  white 12px/500 uppercase, radius 0.
- Secondary: 1px hairline border, black text, 12px/500 uppercase, height 28-32px,
  `padding: 0 12px`.
- Size chips: **64x40px** in a 4-column grid at 1440 (7 across on the PDP row),
  4px gap, `background:#f7f7f7`, radius 2px, 12px/400, `padding: 10px 12px`;
  sold-out chip = diagonal strike, muted text.

## Product page (1440)

- Gallery: left half, **720px** wide, images **720x1400** (ratio 0.514), stacked,
  full-bleed to the left and top edges; "1 / 10" counter bottom-left; arrows at
  the vertical middle.
- Right column: **472px** wide, starting at x=844 (124px gutter each side).
- Title 12px/500 with variant suffix; price right-aligned (compare muted struck,
  current black, sale flag 11px red under it).
- Label rows ("Colour", "Size") 12px/700 with a right-aligned 12px action link.
- Trust rows: 12px, hairline separated, 44px tall, icon 16px, chevron right.
- Accordions: "+ Product Details" 12px/500 uppercase, hairline top border.
- At 390: gallery full width, one image per swipe, column below it, same 12px type.

## What this means for HOMEN

- HOMEN's current giant Archivo display type (up to ~100px) is not in this system.
  Page titles become 16px/500; statements and headings become 12-22px.
- The ticker bar above the header goes: the reference has nothing there.
- Dark blocks stay only where HOMEN's photography is dark; the store surface is
  white with hairlines.
