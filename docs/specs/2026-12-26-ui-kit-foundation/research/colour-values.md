# colour-values: which exact colours meet WCAG AA, and can any accent colour be made readable by one rule?

Calculated on 2026-12-26 with `calc/contrast.ts` (`bun calc/contrast.ts`): WCAG relative luminance on sRGB, translucent colours composited on the surface below, lightness moved in OKLCH. The conversion gives back five colours of `beui-style.md` exactly.

## Answer

- **Yes, one rule covers every accent.** Tried on 4,913 accents spread evenly over sRGB, in both themes: no pair falls below its minimum.
- Only three greys of beUI have to change, and in light the change of the text grey can't be seen (`#636363` to `#626262`).

## The neutral greys

Lowest contrast over the page, a card, both under hover (7% foreground) and both under press (10% foreground).

| Token | beUI | Light | Lowest | beUI | Dark | Lowest | Minimum |
|---|---|---|---|---|---|---|---|
| `foreground` | `#0b0b0b` | same | 14.63 | `#f2f2f2` | same | 11.62 | 4.5 |
| `mutedForeground`, also placeholder | `#636363`, placeholder at 60% | `#626262` | 4.53 | `#868686`, placeholder at 60% | `#989898` | 4.51 | 4.5 |
| `outline`: checkbox, radio, switch when off | `#636363` at 50 to 60% | `#7e7e7e` | 3.02 | `#868686` at 50 to 60% | `#7a7a7a` | 3.03 | 3 |
| `ring`, the value of `mutedForeground`, on page and card | black at 12% | `#626262` | 5.59 | white at 10% | `#989898` | 5.91 | 3 |

## The rule for a colour family (primary, destructive, success, warning)

From one colour, per theme:

| Role | Rule | Lowest over all 9,826 cases |
|---|---|---|
| `fill` | the colour itself, never changed | |
| `on` | black or white, whichever has more contrast | 4.58 |
| `hover`, `pressed` | 10% and 20% mixed towards the page; if `on` would fall below 4.5 when pressed, both go away from `on` instead | 4.86 and 4.5 |
| `tint`, `tintHover` | 10% and 16% of the colour over the surface | |
| `text` | the colour, its lightness moved only as far as needed on page, card and its own tints | 4.5 |
| `outline` | the same, for lines | 3 |

- Pure black and white are needed for `on`: with beUI's off-black and off-white the worst accent gets 4.38.
- The hue moves by 2.1 degrees at most.
- Text selection, `primary` at 25% under `foreground` text: 6.69 at worst.

| Family | Theme | `fill` | `on` | `hover` | `pressed` | `text` | `outline` |
|---|---|---|---|---|---|---|---|
| primary | light | `#171717` | white | `#2e2e2e` | `#454545` | `#171717` | `#171717` |
| primary | dark | `#f5f5f5` | black | `#dfdfdf` | `#c8c8c8` | `#f5f5f5` | `#f5f5f5` |
| destructive | light | `#ee343b` | black | `#ef484e` | `#f15c62` | `#c60020` | `#ed333b` |
| destructive | dark | `#ee343b` | black | `#f0484f` | `#f15d62` | `#ff4e4e` | `#ee343b` |
| success | light | `#00be6a` | black | `#19c479` | `#32ca87` | `#007640` | `#009753` |
| success | dark | `#00be6a` | black | `#02ad62` | `#049c59` | `#00be6a` | `#00be6a` |
| warning | light | `#f9a300` | black | `#f9ac19` | `#fab532` | `#935e00` | `#ba7800` |
| warning | dark | `#f9a300` | black | `#e29502` | `#cb8704` | `#f9a300` | `#f9a300` |

## What the user should know

- beUI's status colours fail as text in light: red 3.94, green 2.39, amber 1.99. beUI itself bypasses its tokens there (`beui-style.md`, line 39).
- A bright blue such as `#0285f7` (beui-native's primary) gets **black** text: 5.70 against 3.68 for white. An app that wants white text has to choose a darker blue.
- An accent can vanish as a fill: navy `#001f5b` has 1.09:1 against the dark page. A line in `outline` around every accent-filled control solves it, and can't be seen when the fill is strong enough by itself.

## Not checked

- How it looks. The exact input outline: 1.4.11 is arguable there (`beui-contrast.md`), and a 3:1 line around every field changes beUI's airy look. To be shown in the mockups.
- Colour blindness, APCA, wide-gamut colours.
