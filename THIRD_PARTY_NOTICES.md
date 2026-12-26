# Third party notices

Everything that reaches a user of pickman is written in this repository. Where values were
adapted from another project, that project stands below with its notice. One section per
project; a later ticket appends its own and leaves the others as they are.

## beUI

pickman's look and motion follow beUI (https://beui.dev, the clone read at commit `0820a35`
of 2026-12-25). No code was copied: the values below were read out of it, measured and written
again, and several were changed, mostly to reach the contrast minimums of WCAG 2.2 level AA.
What was read, and where it stands today, is written down in
`docs/specs/2026-12-26-ui-kit-foundation/research/beui-style.md`.

### Which values come from beUI

- **Colours** (`design/tokens/light.tokens.json`, `dark.tokens.json`): the monochrome
  palette, read from beUI's OKLCH values and written as sRGB. Page `#fcfcfc` and `#151515`,
  card `#f5f5f5` and `#1c1c1c`, text `#0b0b0b` and `#f2f2f2`, the hairlines at 6% and 12% in
  light and 5% and 10% in dark, the accent `#171717` and `#f5f5f5`, and the status colours
  `#ee343b`, `#00be6a` and `#f9a300`. Changed here: `mutedForeground` (`#626262` and
  `#989898`) and `outline` (`#7e7e7e` and `#7a7a7a`) were darkened or lightened until they
  reach 4.5:1 and 3:1 on every surface, and the text and line versions of each family are
  derived by the accent rule instead of being given by hand.
- **Type** (`design/tokens/base.tokens.json`): the scale display 48/48/600, title 30/36/500,
  heading 20/28/500, subheading 16/24/500, body 14/20/400, caption 12/16, micro 11/16/500 and
  code 13/20/400, with tracking -0.025em on the headings. Inter and JetBrains Mono are the
  families; beUI's third family, Plus Jakarta Sans, is not used.
- **Radii and control heights**: 6 for the checkbox, 8 for rows, 16 for panels and cards, 24
  for large containers, pills for every other control; the concentric rule inner = outer minus
  the gap; heights 32, 40 and 48. The touch heights 40, 48 and 56 are pickman's own.
- **Shadows**: `0 8px 24px -8px` black at 16% for what floats, beUI's soft panel shadow, and
  `0 25px 50px -12px` black at 25% for dialogs, the one its MorphingModal carries. Changed here:
  these two are the whole set, where beUI's code gives several floating surfaces a shadow of
  their own — the centre dialog `0 25px 25px` black 15%, the bottom sheet the two layers
  `0 20px 25px -5px` and `0 8px 10px -6px` black 10%, the morph popover `0 10px 18px` black 14%,
  the Switch thumb two more — and gives a toast none at all; here a card from the bottom carries
  the dialog shadow, a toast the panel one, and nothing stacks two layers, because every value
  has to reach all three platforms as one token and egui has to approximate each soft shadow
  itself.
- **Curves**: `cubic-bezier(0.16, 1, 0.3, 1)` for entering and leaving, and
  `cubic-bezier(0.77, 0, 0.175, 1)` for loops. The colour curve
  `cubic-bezier(0.4, 0, 0.2, 1)` comes from Tailwind's theme, which beUI uses.
- **Springs**, as stiffness / damping coefficient / mass: press 500 / 30 / 0.6,
  swap 460 / 30 / 0.55, glide 360 / 32 / 0.6 (beUI's `SPRING_LAYOUT`), pill 245 / 36 / 1.2
  (its tabs indicator), unroll 685.4 / 46.1 / 1 (its select, computed from duration and
  bounce), panel 420 / 40 / 0.5, and sheet 380 / 40 / 0.8 (from beui-native).

### Notice

```text
MIT License

Copyright (c) 2026 Saurabh Chauhan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
