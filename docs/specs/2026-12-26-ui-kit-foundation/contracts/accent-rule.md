# The accent rule

One colour becomes a family of eight. The rule applies to `primary`, `destructive`, `success` and `warning`, once for light and once for dark. It runs in two places:

- in the generator, for the values in the token files;
- in the behaviour layer of every platform, because an application can replace `primary` while it runs.

`vectors/accent.json` holds cases with their results. The generator, Svelte, Dart and Rust must all reproduce them. Each channel may differ by 1 of 255.

## Input

- `fill`: an opaque sRGB colour with 8 bits per channel.
- `page` and `card`: the values of `color.background` and `color.card` in the same theme.
- An application gives `primary` as one colour for both themes, or as a pair, one for light and one for dark. A colour with transparency is refused.

## Words used below

- **Contrast** is the contrast ratio of WCAG 2.2, from 1 to 21.
- **Mix(a, b, share)** is `a × (1 − share) + b × share` per channel, on the sRGB values as they are written, not on linear light.
- **Rounded** means rounded to 8 bits per channel. Every contrast below is measured on rounded colours.

## Output

| Role | Rule |
|---|---|
| `fill` | The input, never changed. |
| `on` | `#000000` or `#ffffff`, whichever has more contrast with `fill`. When both have the same, `#000000`. |
| `hover` | Mix(`fill`, target, 0.10), rounded. |
| `pressed` | Mix(`fill`, target, 0.20), rounded. |
| `tint` | `fill` with alpha 0.10, drawn over the surface. |
| `tintHover` | `fill` with alpha 0.16, drawn over the surface. |
| `text` | `fill`, its lightness moved until it reaches 4.5 on every surface below. |
| `outline` | `fill`, its lightness moved until it reaches 3 on every surface below. |

`selection` is not part of the family. It is `primary.fill` with alpha 0.25.

### The target of `hover` and `pressed`

1. Try the page: compute Mix(`fill`, `page`, 0.20), rounded. When `on` has a contrast of at least 4.5 with it, the target is `page`.
2. Otherwise the target is the opposite of `on`: `#ffffff` when `on` is black, `#000000` when `on` is white.

`hover` and `pressed` always share one target.

### The surfaces of `text` and `outline`

Six colours: `page`, `card`, and `fill` at alpha 0.10 and at alpha 0.16 over each of the two. The four mixed ones are rounded.

### Moving the lightness

1. When `fill` already reaches the minimum on all six surfaces, the result is `fill` itself.
2. Otherwise convert `fill` to OKLCH, with the constants that Björn Ottosson published in https://bottosson.github.io/posts/oklab/.
3. Move the lightness only: down towards 0 in light, up towards 1 in dark. Hue and chroma stay.
4. Find the smallest move that reaches the minimum on all six surfaces, by halving the interval 40 times. Test each candidate after converting it to sRGB and rounding it.
5. When a candidate does not exist in sRGB, keep its lightness and hue and lower its chroma until it does, by halving 30 times. A channel counts as inside sRGB between −0.0001 and 1.0001 on linear light. Clip what is left.

## What the rule guarantees

Checked on 4,913 colours spread evenly over sRGB, in both themes, 9,826 cases together:

| Pair | Lowest contrast | Minimum |
|---|---|---|
| `on` with `fill` | 4.58 | 4.5 |
| `on` with `hover` | 4.86 | 4.5 |
| `on` with `pressed` | 4.50 | 4.5 |
| `text` with every surface | 4.50 | 4.5 |
| `outline` with every surface | 3.00 | 3 |

## What follows from it

- A bright blue such as `#0285f7` gets black text: black has a contrast of 5.70, white 3.68. An application that wants white text has to choose a darker blue.
- A fill can be nearly the same as the page: navy `#001f5b` has a contrast of 1.09 with the dark page. So every part that is filled with `primary.fill` also carries a line in `primary.outline`.
- Such a fill hardly changes under the pointer, because both states mix it towards a colour it already resembles. This is accepted.
