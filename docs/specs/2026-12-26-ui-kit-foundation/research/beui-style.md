# beui-style: What is beUI's visual and motion language as exact values, for the components it shares with shadcn/ui?

## Answer

- **Look:** monochrome with hairline borders; pill controls of 32, 40 and 48 px, 16 px panels, 8 px rows, one soft shadow (`brand.md:44-60,74-81,111-113`).
- **Motion:** four curves and eight springs (`lib/ease.ts:5-75`). Presses shrink to 0.97, exits usually run shorter than entrances, and reduced motion drops movement but keeps opacity (`brand.md:141-143`).
- **Code beats docs:** Input is 44 px, not 40 (`input.tsx:151`); dialogs and sheets use bigger shadows (`morphing-modal.tsx:167`, `bottom-sheet.tsx:187`).
- **Hard to port:** `layoutId`, `layout`, animated `clip-path`, blur, backdrop blur, `pathLength`, masks, the goo filter. beui-native drops blur (`button/README.md:45`).
- **Missing in beUI:** standalone textarea, skeleton and progress (`lib/registry.ts`).
- **beui-native** keeps the shared springs, adds 44-48 pt touch areas, drag gestures and haptic callbacks, and uses a blue primary, `#0285f7` (`theme.css:12`).

## Details for the spec

Web clone: `research\src\beui` at commit `0820a35` (2026-12-25). `lib/`, `src/`, `brand.md` and `AGENTS.md` sit at its root; other web files are relative to `components/motion/`. Native clone: `research\src\beui-native` at `2398ef9` (2026-12-20); native files are relative to `src/components/`. Sizes are px on web, pt on native.

### Colour tokens

Source: `src/styles/globals.css:28-89`. Hex values are my OKLCH to sRGB conversion; `*` means outside sRGB, channels clipped.

| Token (aliases) | Light | Dark | Use |
|---|---|---|---|
| `background` | `oklch(99% 0 0)` = `#fcfcfc` | `#151515` | page, panels, dialogs |
| `card` (`muted`, `secondary`, `popover`) | `oklch(97% 0 0)` = `#f5f5f5` | `#1c1c1c` | raised fills, hover fills |
| `foreground` (`card-`, `popover-`, `secondary-foreground`) | `oklch(15% 0 0)` = `#0b0b0b` | `oklch(96% 0 0)` = `#f2f2f2` | text |
| `muted-foreground` | `oklch(50% 0 0)` = `#636363` | `oklch(62% 0 0)` = `#868686` | secondary text, icons |
| `border` (`input`) | `#0b0b0b` at 6% | white at 5% | hairlines |
| `border-strong` (`ring`) | `#0b0b0b` at 12% | white at 10% | hovered borders, focus ring |
| `primary` | `#171717` | `#f5f5f5` | filled emphasis, checked state |
| `primary-foreground` | `#fafafa` | `#151515` | content on primary |
| `accent` | `oklch(72% 0.18 195)` = `#00c5c7`* | `oklch(80% 0.18 195)` = `#00dfe1`* | small highlights, text selection at 30% |
| `accent-foreground` | `oklch(15% 0 0)` = `#0b0b0b` | `#151515` | content on accent |
| `destructive` (`danger`) | `oklch(62% 0.22 25)` = `#ee343b` | same | errors |
| `success` | `oklch(70% 0.18 155)` = `#00be6a`* | same | status |
| `warning` | `oklch(78% 0.18 75)` = `#f9a300`* | same | status |
| `neon` | `oklch(80% 0.22 145)` = `#45e059` | same | beUI extra |
| `glass-bg` / `glass-border` | `oklch(99% 0 0 / 0.55)` / `oklch(15% 0 0 / 0.08)` | `rgb(28 28 28 / 0.55)` / white 8% | with blur 20 + saturate 160% |
| `glass-strong-bg` / `glass-thin-bg` | white 70% / white 45% | `rgb(28 28 28 / 0.6)` / `rgb(21 21 21 / 0.45)` | with blur 16 / blur 12 |

Badge and Alert bypass these tokens with Tailwind emerald and amber (`animated-badge.tsx:57-58`).

### Type, radius, size, elevation

| Group | Values | Evidence |
|---|---|---|
| Fonts | Inter (UI), Plus Jakarta Sans (h1 to h3), JetBrains Mono (code) | `brand.md:13-17` |
| Type scale, size/line/weight | display 48/48/600; page title 30/36/500; section 20/28/500; subsection 16/24/500; body 14/20/400; caption 12/16/400 or 500; micro 11/16/500; code 13/20/400 | `brand.md:25-34` |
| Tracking | headings -0.025em; body 0; changing numbers use tabular figures | `brand.md:38-39` |
| Radius | checkbox 6; menu rows and slider track 8; panels, cards, dialogs, sheets 16; multi-line inputs and large containers 24; all other controls full | `brand.md:46-68` |
| Concentric rule | inner radius = outer radius - gap (16 - 8 = 8) | `brand.md:58-60` |
| Control sizes | sm 32 h, px 12, text 12, icon 14; md 40 h, px 20 (button) or 16 (field), text 14, icon 16; lg 48 h, px 24, text 16, icon 16 | `brand.md:76-81` |
| Soft panel shadow | `0 8px 24px -8px rgb(0 0 0 / 0.16)` | `brand.md:112` |
| Focus, small controls | 2px `ring`, 2px `background` offset | `checkbox.tsx:97` |
| Focus, select and combobox | 2px ring of `foreground` 20% | `select.tsx:392` |
| Focus, tabs, accordion, slider | 2px `muted-foreground` outline, inset 2px | `tabs.tsx:674`, `bouncy-accordion.tsx:228`, `range-slider.tsx:83` |
| Focus, Button | none declared in the component | `button/base.tsx:137-145` |

### Curves

| Token | cubic-bezier | Use | Evidence |
|---|---|---|---|
| `EASE_OUT` | 0.16, 1, 0.3, 1 | entrances, exits | `lib/ease.ts:5` |
| `EASE_IN` | 0.55, 0, 1, 0.45 | falling objects only | `lib/ease.ts:7` |
| `EASE_IN_OUT` | 0.77, 0, 0.175, 1 | moves between two rests, loops | `lib/ease.ts:8` |
| `EASE_DRAWER` | 0.32, 0.72, 0, 1 | drawers, sheets | `lib/ease.ts:9` |
| center dialog only | 0.2, 0, 0.2, 1 | unfold and fold | `center-morph-modal.tsx:192` |
| Motion default when a tween names no ease | 0, 0, 0.58, 1 | input error, reduced-motion fades | https://unpkg.com/motion-dom@12.43.0/dist/es/animation/interfaces/motion-value.mjs |
| CSS colour transitions | 0.4, 0, 0.2, 1 over 150 ms | hover colours, unless a duration is given | https://unpkg.com/tailwindcss@4.3.5/theme.css |

Published ranges: press 100-160 ms, tooltip or popover 125-200, dropdown or select 150-250, modal or drawer 200-500 (https://beui.dev/docs/motion-patterns).

### Springs

Stiffness / damping / mass. Damping ratio, overshoot and settle time (within 1%, unit step) are my arithmetic, as are the constants for springs the source writes as duration and bounce; those follow Motion 12.43.0's formula (https://unpkg.com/motion-dom@12.43.0/dist/es/animation/generators/spring.mjs).

| Spring | k / c / m | Ratio | Overshoot | Settle | Evidence |
|---|---|---|---|---|---|
| `SPRING_PRESS` | 500 / 30 / 0.6 | 0.87 | 0.4% | 162 ms | `lib/ease.ts:15` |
| `SPRING_BOUNCE` | 480 / 24 / 0.7 | 0.65 | 6.6% | 247 ms | `lib/ease.ts:23` |
| `SPRING_SWAP` | 460 / 30 / 0.55 | 0.94 | 0 | 200 ms | `lib/ease.ts:31` |
| `SPRING_PANEL` | 420 / 40 / 0.5 | 1.38 | 0 | 387 ms | `lib/ease.ts:39` |
| `SPRING_LAYOUT` | 360 / 32 / 0.6 | 1.09 | 0 | 321 ms | `lib/ease.ts:47` |
| `SPRING_MOUSE` | 200 / 15 / 0.3 | 0.97 | 0 | 239 ms | `lib/ease.ts:55` |
| `SPRING_GLIDE` | 700 / 50 / 0.5 | 1.34 | 0 | 287 ms | `lib/ease.ts:63` |
| `SPRING_MORPH` (0.5 s, bounce 0.22) | 334.1 / 28.5 / 1 | 0.78 | 2.0% | 356 ms | `lib/ease.ts:71` |
| switch thumb | 800 / 80 / 4 | 0.71 | 4.3% | 466 ms | `switch.tsx:10` |
| tabs indicator | 245 / 36 / 1.2 | 1.05 | 0 | 514 ms | `tabs.tsx:77-82` |
| slider grab | 500 / 14 / 0.7 | 0.37 | 28% | 429 ms | `range-slider.tsx:18` |
| accordion row, and close (0.55 s, 0.38) | 382.9 / 24.3 / 1 | 0.62 | 8.4% | 324 ms | `bouncy-accordion.tsx:73-92` |
| accordion open (0.58 s, 0.32) | 300.1 / 23.6 / 1 | 0.68 | 5.4% | 377 ms | `bouncy-accordion.tsx:79-83` |
| accordion chevron (0.42 s, 0.28) | 527.4 / 33.1 / 1 | 0.72 | 3.8% | 287 ms | `bouncy-accordion.tsx:99-103` |
| select unfold (visual 0.2 s, 0.12) | 685.4 / 46.1 / 1 | 0.88 | 0.3% | 185 ms | `select.tsx:45-49` |
| morph select close (0.35 s, 0) | 696.0 / 52.8 / 1 | 1.00 | 0 | 252 ms | `select-morph.tsx:39` |
| gooey popover open (visual 0.3 s, 0.15) | 304.6 / 29.7 / 1 | 0.85 | 0.6% | 256 ms | `popover.tsx:44-48` |
| gooey popover close (visual 0.21 s, 0.15) | 621.7 / 42.4 / 1 | 0.85 | 0.6% | 179 ms | `popover.tsx:49-53` |
| morph popover open (0.26 s, 0) | 1261.2 / 71.0 / 1 | 1.00 | 0 | 187 ms | `popover-morph.tsx:258` |

### Look, per component

"Soft" is the soft panel shadow above. h = height, px/py = horizontal/vertical padding. Text is size/line/weight.

| Component | Size | Radius | Border, surface, text tokens | Text | Shadow | Evidence |
|---|---|---|---|---|---|---|
| Button | sm 32 h, px 12, gap 6; md 40 h, px 20, gap 8; lg 48 h, px 24, gap 8; icon 32x32 | full | primary: `primary` fill, `primary-foreground`, hover fill 90%. secondary: 1px `border`, `card`, `foreground`. ghost: `muted-foreground`, hover `foreground` on `muted` 60%. outline: 1px `border`, clear, hover `muted` 60%. Disabled 50% opacity | 12, 14 or 16; 500 | none | `button/base.tsx:59-72,138-140` |
| Input | 44 h; px 14, or 40 on a side with an icon; icon 16 at 12 from the left; label gap 6 | full | 1px `border`, clear fill, `foreground`; placeholder `muted-foreground` 60%. Focus: border `foreground` 40% + 2px `ring` at 40%. Error: `destructive` border + 2px ring at 25%. Disabled 60% | field 16/24; label 14/500; error 12 | none | `input.tsx:125-196,249` |
| Textarea (stand-in: PromptInput) | padding 8, text inset 8, line 24, grows from 2 to 8 rows | 24 | 1px `border` 80%, `background`; focus border `foreground` 25%; placeholder `muted-foreground` 55% | 14/24 | none | `components/agents/prompt-input.tsx:152-153,226-232,303,418`; `brand.md:65` |
| Checkbox | box 20; mark 12, stroke 3 on a 24 grid; gap to label 12 | 6 | 2px `muted-foreground` 50% on `background`; checked: `primary` border and fill, `primary-foreground` mark. Disabled 60% | label 14; description 12 `muted-foreground` | none | `checkbox.tsx:74,96-117,155-161` |
| Switch | track 48x28, padding 4, thumb 20 | full | off `muted-foreground` 60%, on `primary`; thumb `background`. Disabled 60% | label 14 | thumb: `0 4px 6px -1px` and `0 2px 4px -2px`, black 10% | `switch.tsx:81-91,103` |
| Radio | ring 20, dot 8; group gap 12 | full | 2px `muted-foreground` 50%, selected `primary`; dot `primary`. Disabled 60% | as Checkbox | none | `radio.tsx:132,242-253` |
| Slider | track 40 h, full width; handle 4x24; tick dots 4, at most 50 | track 8, handle full | track `muted`; fill `primary` 15%, inset 2; handle `primary`; ticks `foreground` 25%. Disabled 50% | none | none | `range-slider.tsx:51-66,79-115` |
| Tabs | pill: list padding 4, gap 4, trigger px 14, py 6 (list 40 h). segment: padding 2, gap 0 (36 h). underline: trigger min 44 h, px 12 | full; underline square | list `card`; indicator `primary`; label `muted-foreground`, selected `primary-foreground`. underline: 1px `border` rule and 1px `primary` line, selected `foreground` | 14/500 | none | `tabs.tsx:213-217,607-620,653,669-685` |
| Accordion | row min 54 h, px 20, gap 16; icon box 28; chevron 16; body px 20, pb 20 | 28 at the ends of each group, 0 between joined rows | no border; `card`; body and chevron `muted-foreground`. Disabled 50% | title 16/500; body 14/24 | none | `bouncy-accordion.tsx:190-260,291-295` |
| Dialog: MorphingModal | max width 384, padding 20, 16 from the viewport edges | 16 | 1px `border`, `background`; scrim `background` 5% + blur 10 + saturate 140% | set by content; demo titles 16 and 20/500, body 14 | `0 25px 50px -12px`, black 25% | `morphing-modal.tsx:130,144,167,171` |
| Dialog: CenterMorphModal | max width 416; close button 32, 16 from the top right | 16 | 1px `border`, `background`; scrim `background` 10% + blur 8; close button `foreground` 5% | set by content; demo title 24/500 | drop shadow `0 25px 25px`, black 15% | `center-morph-modal.tsx:261,271,312,341` |
| Drawer (side sheet) | 320 wide, at most 85% of the viewport, full height | 16 on the two corners facing the page | 1px `border` on that edge, `background`; scrim black 40% + blur 8 | set by content; demo padding 24, title 14/500 | soft | `drawer.tsx:128,165-170` |
| Bottom sheet | max width 672; rests at 50% or 92% of viewport height; handle 40x6; header px 16; body px 16, pb 24 | 16 on top | 1px `border`, `background`; handle `muted-foreground` 40%; scrim `background` 40% + blur 8 | title 16/500; description 14 | `0 20px 25px -5px` and `0 8px 10px -6px`, black 10% | `bottom-sheet.tsx:59,162,186-187,197-232` |
| Tooltip | px 12, py 4 (26 h for one line); max width 320; 8 from the anchor; arrow 12 | 13 | 1px `border`, `background`, `foreground` | 12/500 | soft | `tooltip-surface.tsx:65`; `tooltip.tsx:707`; `tooltip/use-position.ts:228` |
| Popover: gooey | padding 16; max width 320; 14 from the trigger | 16 | no border; `popover` | set by content | none | `popover.tsx:278-280,694-706,745` |
| Popover: morph | no padding of its own (demo 8); 8 from the trigger | 16 | 1px `border`, `background` | set by content | drop shadow `0 10px 18px`, black 14% | `popover-morph.tsx:316-317,513,532` |
| Dropdown menu | min width 192, padding 8, 6 from the trigger; rows 32 h, px 12, gap 8, icon 16; separator 1px, my 4 | panel 16, rows 8 | 1px `border`, `background`; active row `foreground` 7%; icons `muted-foreground`; destructive row: `destructive` text on 10%. Disabled 50% | rows 14; labels 12/500 `muted-foreground` | soft | `dropdown-menu/menu-panel.tsx:259`; `menu/menu-item-highlight.tsx:9,36`; `dropdown-menu.tsx:586,598` |
| Select | trigger 40 h, px 16; panel as wide as the trigger, padding 8, 8 away; rows as Dropdown menu; check 14 at the row's end | trigger 20, panel 16, rows 8 | 1px `border`, `background`; hover `border-strong`. Disabled 50% | 14 | soft | `select.tsx:60-68,391-394,677,687,741-758` |
| Combobox | field 40 h, px 16, min width 208; panel 6 away; list padding 8, max 256 h; rows 32 h | field full, panel 16, rows 8 | 1px `border`; clear field; panel `background`; active row `muted`. Disabled item 45% | 14 (16 on touch); group label 11/500 uppercase, +0.12em | none | `combobox/trigger.tsx:37,197-203`; `combobox/list.tsx:37,74,170-179`; `combobox/listbox-panel.tsx:51,149` |
| Toast | 36 h pill; pl 10 with an icon or 14 without, pr 14, gap 8, icon 16; max width 360; 24 from the edges, 16 below 640px; 3 visible | full; 16 with a description | 1px `border-strong`, `background`; optional tint 10-14% of the status colour | 13/18, title 500; description `muted-foreground` | none | `animated-toast-stack.tsx:186-197,286`; `animated-toast-stack/toast-body.tsx:16-31,162,196-236` |
| Badge | sm 24 h, px 8, gap 6, icon 12; md 32 h, px 12, gap 8, icon 14 | full | 1px border. neutral `border`, `card`, `muted-foreground`; info and loading `primary` 30% on `muted`; success and warning: emerald-500 or amber-500 at 30% border and 10% fill, text shade 600 (dark 400); danger `destructive` 30% and 10% | 11 or 12; 500 | none | `animated-badge.tsx:54-71,159` |
| Card | padding and gap 24; compact 16 | 16 | outlined: 1px `border`, `background`. muted: `muted` fill. Hover `border-strong`; selected `primary` border + 1px `primary` ring | title 16/500, line 1.375; description 14, line 1.625, `muted-foreground` | none | `card.tsx:13-27,114-119,158,170` |
| Avatar | 28, 36 or 44; groups overlap by a third | full | `card` fill, `muted-foreground` initials, 2px `background` ring | 11, 12 or 14; 500 | none | `avatar-group.tsx:20-24,60,135` |
| Skeleton (stand-in: table rows) | bar 12 h, two thirds of the cell wide, or 40 when right-aligned; 3 rows | full | `muted` | none | none | `table/skeleton-rows.tsx:26-30`; `table/index.tsx:101` |
| Progress (stand-in: FileUpload bar) | 6 h, full width | full | track `muted`; fill `primary`, or `success` when done | none | none | `file-upload.tsx:415-437` |
| Spinner (Loader) | 32 by default; stroke 9% of the size, at least 2; quarter arc over a 20% ring; 17 variants | n/a | `foreground` | none | none | `loader.tsx:9-26,69,133-165` |

### Motion, per component

A name in capitals is a token above. "Path back" means the exit retraces the entrance.

| Component | Enter | Exit | Press, hover, drag | Selection or state change | Reduced motion keeps | Evidence |
|---|---|---|---|---|---|---|
| Button | none | none | press scale 1 to 0.97, `SPRING_PRESS`; hover changes colour only; optional ripple scale 0.05 to 1, opacity 0.3 to 0, 800 ms `EASE_OUT` | StatefulButton: new letters y 105% to 0, blur 6 to 0, 25 ms apart, `SPRING_SWAP`; old letters to y -105%, 160 ms `EASE_OUT`; icon width 0 to 24 and scale 0.7 to 1 | colour; 150 ms label crossfade | `button/base.tsx:79,133-134,163-166`; `button/stateful.tsx:50-102,198` |
| Input | error text opacity, y -4 to 0, blur 4 to 0, 200 ms | path back | focus and error colours, 200 ms | error shakes x 0, -6, 6, -4, 4, -2, 0 over 450 ms; success check draws in 350 ms `EASE_OUT` | colours, text fade, a finished check | `input.tsx:109-116,151,207-216,233-247` |
| Textarea | none | none | border colour, 150 ms | height is set directly, without a transition | everything | `components/agents/prompt-input.tsx:221-233,303` |
| Checkbox | mark opacity, scale 0.5 to 1, 160 ms `EASE_OUT`; line draws in 300 ms (dash 200) after 40 ms | opacity, scale to 0.5, blur to 4, 160 ms | press scale 0.92, `SPRING_PRESS` | box colours, 200 ms | colours; the mark appears at once | `checkbox.tsx:90-101,118-143` |
| Switch | none | none | pressed thumb scale 0.9; pressing while disabled shakes x 0, -2, 2, -1, 0 over 600 ms after 200 ms | thumb travels 20 on its own spring; track colour 200 ms | colour; the thumb jumps | `switch.tsx:10,45-60,81-90` |
| Radio | none | none | press scale 0.92, `SPRING_PRESS` | one dot glides from ring to ring, `SPRING_LAYOUT`; ring colour 200 ms | colour; the dot jumps | `radio.tsx:238-254` |
| Slider | none | none | held handle stretches scaleY 1 to 1.35 on the grab spring | handle and fill follow the value on `SPRING_GLIDE` | position, unsmoothed | `range-slider.tsx:45-57,110-115` |
| Tabs | panel opacity, y 4 to 0, 180 ms `EASE_OUT` | the old panel hides at once | hover colour, 150 ms | indicator glides on the tabs spring; label colour changes exactly at its edge; optional icon width 0 to auto, scale 0.6 to 1, `SPRING_SWAP` | the 180 ms fade; the indicator jumps | `tabs.tsx:77-82,345-399,516-528,730-738` |
| Accordion | body height 1 to auto on the open spring; text fades in 180 ms `EASE_OUT` | height on the close spring | none | the open row pulls away: 12 gap and corners 0 to 28 on the row spring; chevron turns 0 to 180 degrees | nothing; every duration is 0 | `bouncy-accordion.tsx:73-103,179-210,251-291` |
| MorphingModal | opacity, y 40 to 0 (bottom) or 20 to 0 (center), scale 0.97 to 1, `SPRING_PANEL`; scrim 200 ms | y back, scale 0.98, opacity, 180 ms `EASE_OUT`; scrim 150 ms | none | new view y 8 to 0, blur 4 to 0, 240 ms; old view y -8, 160 ms; height `SPRING_PANEL` | opacity; views fade 180 and 140 ms | `morphing-modal.tsx:100-101,123-127,155-164,177-222` |
| CenterMorphModal | clip opens from a 48% inset at the center, 430 ms; scrim 280 ms | path back, 300 ms; scrim 200 ms | close button press 0.95 | close button scale 0.8 to 1, 200 ms, after 160 ms | 140 ms fade; scrim 100 ms | `center-morph-modal.tsx:185-201,247-258,284-340` |
| Drawer | x 100% to 0, 450 ms `EASE_DRAWER`; scrim 250 ms | x to 100%, 300 ms; scrim 200 ms | touch or pen swipe closes past 35% of the width or 500 px/s; pull outward 1:1, inward 4% | none | fades, 200 and 150 ms | `drawer.tsx:20-25,90-102,121-160` |
| Bottom sheet | y 100% to 0, 500 ms `EASE_DRAWER`, scrim too | path back, 500 ms | drag by the handle; closes past 120 or 600 px/s; a flick up past 500 px/s goes to the next snap; pull resists 2% up, 40% down | snap height changes without a transition | 180 ms fade | `bottom-sheet.tsx:24,97-131,153-184` |
| Tooltip | after 120 ms: opacity, scale 0.97 to 1 from the anchor, 180 ms `EASE_OUT`; at once from the keyboard, or within 300 ms of another tooltip | 120 ms | hover | none | the fade | `tooltip-surface.tsx:8-28`; `tooltip.tsx:57,310-318,397-401` |
| Popover: gooey | trigger shape flows into the panel on its open spring, through a blur 8 and alpha x22 -10 filter | path back on its close spring | hover mode opens after 100 ms, closes after 120 ms | none | fades, 150 and 120 ms | `popover.tsx:44-60,132-143,355-373,664-677` |
| Popover: morph | clip grows from 8% to 100% at the trigger's corner, on its spring; opacity over the first 15% | path back, 200 ms `EASE_OUT` | none | none | 120 ms fade | `popover-morph.tsx:256-268,382-434` |
| Dropdown menu | opacity 120 ms; scale 0.94 to 1 and 6 of travel, 200 ms `EASE_OUT`; at once from the keyboard | opacity, scale 0.97, 3 of travel, 120 ms | submenu opens after 100 ms; 300 ms diagonal grace | highlight glides on `SPRING_LAYOUT` after the pointer and jumps after a key; check scale 0.6 to 1, `SPRING_PANEL` | fades, 150 and 120 ms; the highlight jumps | `dropdown-menu/menu-panel.tsx:25-30,183-212`; `menu/menu-item-highlight.tsx:31-39`; `dropdown-menu.tsx:41-43,301-314` |
| Select | panel unrolls from an 8 lip on the unfold spring; at 40% it pulls 8 away while its near corners go 0 to 16; rows y -4 to 0, 120 ms; at once from the keyboard | 150 ms `EASE_OUT` | hover border, 150 ms | trigger's near corners 20 to 0 to 20; chevron 180 degrees; value text y 70% to 0, blur 2 to 0, 180 ms, old text out in 120; highlight as Dropdown menu | 120 ms fades | `select.tsx:41-86,274-282,356-363,422-438,600-629` |
| MorphSelect | the trigger itself grows into the panel, `SPRING_MORPH`; rows y -6 to 0, blur 3 to 0, 35 ms apart after 80 ms | shrinks back on its close spring | as Select | as Select | nothing moves | `select-morph.tsx:35-56,333-372,412-422` |
| Combobox | clip opens from the field's edge, opacity, y 0 to 6, `SPRING_MORPH` | path back, same spring | row text colour, 150 ms | highlight glides, `SPRING_LAYOUT`; check scale 0.82 to 1, 140 ms `EASE_OUT` | nothing moves | `combobox/listbox-panel.tsx:109-130`; `combobox/list.tsx:170-193` |
| Toast | opacity, y 8 to 0, 220 ms `EASE_OUT` | y to 8, opacity, 160 ms; a swiped toast flies 120 sideways or 48 vertically | hover, focus or tap fans the stack out; swipe past 48 or 500 px/s dismisses | each toast behind sits 6 back and 5% smaller; status text y 4 to 0, blur 2 to 0, 200 ms; closes after 4 s, paused while read | 120 ms fade | `animated-toast-stack.tsx:120-135,186,597-656,666-685`; `animated-toast-stack/toast-body.tsx:45-65` |
| Badge | none | none | none | icon y 12 to 0, label y 90% to 0, blur 3 to 0, `SPRING_SWAP`; old content out in 140 ms; width `SPRING_LAYOUT`; colours 300 ms; loading pulses opacity 0.06 to 0.18 and back in 1.6 s and spins once a second | colours; content swaps at once, no pulse or spin | `animated-badge.tsx:86-124,142,155-177,198-205` |
| Card | none | none | interactive only: press 0.985, `SPRING_PRESS`; hover border 200 ms | border and ring, 200 ms | colours | `card.tsx:82-119` |
| Avatar group | opacity 180 ms, scale 0.6 to 1, `SPRING_LAYOUT` | 140 ms | hovered avatar y -3, scale 1.06, neighbours part by three quarters of the overlap, `SPRING_LAYOUT`; +N press 0.92 | +N label y 8 to 0, 160 ms | fades | `avatar-group.tsx:131-139,164-234` |
| Skeleton | none | none | none | opacity 1 to 0.5 to 1 every 2 s, cubic-bezier(0.4, 0, 0.6, 1) | see the note below | `table/skeleton-rows.tsx:28`; https://unpkg.com/tailwindcss@4.3.5/theme.css |
| Progress | none | none | none | fill scaleX to the value, 280 ms `EASE_OUT` | the value; it jumps | `file-upload.tsx:428-443` |
| Spinner | none | none | none | one turn per second, linear | opacity 1 to 0.4 to 1 every 1.4 s, `EASE_IN_OUT` | `loader.tsx:62-65,141-146` |

Under reduced motion beui.dev also cuts every CSS transition and animation to 0.01 ms (`src/styles/globals.css:346-357`). The theme that users install lacks that rule (`lib/theme-css.ts:12-149`), so there CSS colour fades and the skeleton pulse keep running.

### Effects that need a browser or Motion

| Effect | Where | Evidence | beui-native instead |
|---|---|---|---|
| Shared `layoutId` | radio dot, tabs indicator, menu, select and combobox highlight, MorphSelect surface | `radio.tsx:252`; `tabs.tsx:617,650`; `menu/menu-item-highlight.tsx:33`; `combobox/list.tsx:178`; `select-morph.tsx:339,415` | one view per group, sprung to measured positions (`radio/README.md:17`, `tabs/tabs.tsx:349-362`) |
| `layout` projection | accordion, dialog height, badge width, toast reflow, switch thumb, avatars | `bouncy-accordion.tsx:188-284`; `morphing-modal.tsx:155`; `animated-badge.tsx:155`; `animated-toast-stack.tsx:639`; `switch.tsx:89` | springs on measured height and width (`bouncy-accordion/bouncy-accordion.tsx:145-170`) |
| Animated `clip-path` | select, combobox, morph popover, center dialog | `select.tsx:614-626`; `combobox/listbox-panel.tsx:113-127`; `popover-morph.tsx:266-268`; `center-morph-modal.tsx:185-187` | select animates height around pinned content (`select/select.tsx:374-376`) |
| Clipped second label | tabs | `tabs.tsx:345-399` | an overflow-hidden copy per tab (`tabs/tabs.tsx:587-611`) |
| `filter: blur()` | stateful label 6, input error 4, checkbox exit 4, dialog views 4, morph select rows 3, badge 3, select value 2, toast 2 | `button/stateful.tsx:51`; `input.tsx:239`; `checkbox.tsx:123`; `morphing-modal.tsx:183`; `select-morph.tsx:54`; `animated-badge.tsx:87`; `select.tsx:431`; `animated-toast-stack/toast-body.tsx:62` | dropped (`button/README.md:45`, `animated-badge/README.md:30`) |
| `backdrop-filter` | dialog scrim 10; center dialog, drawer and bottom sheet 8; tab edges 2 | `morphing-modal.tsx:130`; `center-morph-modal.tsx:261`; `drawer.tsx:128`; `bottom-sheet.tsx:162`; `tabs.tsx:463` | plain scrims, black 30% and 25% (`bottom-sheet/bottom-sheet.tsx:526`, `morphing-modal/morphing-modal.tsx:241`) |
| SVG `pathLength` | checkbox mark, input check | `checkbox.tsx:131-143`; `input.tsx:207-216` | rotated bars (`src/primitives/drawn-path.tsx:29-66`) |
| CSS mask | tabs overflow, 40 fade | `tabs.tsx:451-453` | 24 pt gradient overlay (`tabs/tabs.tsx:60,85-90`) |
| SVG goo filter and `shape()` | gooey popover; metaballs loader | `popover.tsx:153-174,661-679`; `loader.tsx:385-391` | no popover |

### Where beui-native differs

| Topic | beui-native | Web | Documented as intended? | Evidence |
|---|---|---|---|---|
| Primary colour | `#0285f7`, white text, both themes | `#171717` or `#f5f5f5` | no | `src/styles/theme.css:12-13,28-29` |
| Status colours, light then dark | `#dc2626` `#059669` `#d97706`; `#f87171` `#34d399` `#fbbf24` | one OKLCH value each | no | `src/styles/theme.css:14-16,30-32` |
| Button | press 0.93, hover scale 1.02, ripple 1600 ms, icon button radius 8 | 0.97, colour only, 800 ms, full | hover only (`button/README.md:22`) | `button/button.tsx:31-32,114`; `button/button.styles.ts:65` |
| Touch area | hit slop up to 48 | none | yes | `button/button.styles.ts:24-27`; `switch/switch.tsx:41-45`; `checkbox/checkbox.tsx:34-35` |
| Haptics | never inside a component; hooks are slider `onValueChange` per step, toast `onShow`, avatar `onScrub` | none | yes | `CONTRIBUTING.md:44`; `range-slider/README.md:20`; `toast/toaster.tsx:91`; `avatar-group/avatar-group.tsx:134` |
| Reduced-motion press | opacity 0.7 on Button, 0.85 on Card | no feedback | yes | `button/button.tsx:158-159`; `card/card.tsx:107-108` |
| Switch | adds a 40x24 size; pressed thumb widens by 4 | 48x28 only | yes | `switch/switch.tsx:36-39,122-136`; `switch/README.md:15` |
| Slider | `foreground` fill and handle; a drag starts after 4 sideways and yields to scrolling after 12 vertically | `primary` | gesture only | `range-slider/range-slider.tsx:167-171,305,325` |
| Tabs | swipe to scroll; 24 edge fade, 32 reveal margin; segment radius 8 | arrow buttons, 40 fade, full | scrolling only (`tabs/README.md:31`) | `tabs/tabs.tsx:59-62,92-119` |
| Accordion | close 520 ms at ratio 0.55; text 15 | ratio 0.62; text 16 and 14 | the close | `bouncy-accordion/bouncy-accordion.tsx:60-84,210,240` |
| Bottom sheet | spring 380/40/0.8; tap-close 220 ms (0.32, 0, 0.67, 0); radius 32; whole sheet drags, a flick projects 0.12 s ahead, list scroll hands over | 500 ms curve, radius 16, handle only | yes | `bottom-sheet/bottom-sheet.tsx:43-60,384-450,738` |
| Dialog | bottom card, radius 36, max width 440; opens on 380/38/0.8 from 60% of window height; closes past 110 or 900 pt/s; height spring 420/36/0.7 | see above | yes | `morphing-modal/morphing-modal.tsx:34-58,193-226,413-418` |
| Menu | rows at least 44 h, text 15; panel scale 0.55 to 1 on 380/30/0.6; rows 24 ms apart; slide a finger to choose; a submenu replaces the list | 32 h, 14, scale 0.94, side submenus | yes | `menu/menu.tsx:42-57,293-309,910-992,1058` |
| Select | trigger 44 h, radius 12; rows 40 h; opens 300 ms at ratio 0.88, closes 200 ms | 40 h, radius 20 and 16; 185 and 150 ms | no | `select/select.tsx:42-57,279,498` |
| Toast | top of the screen; 44 h pill grows from a circle, 560 ms in, 420 out; soft shadow; swipe past 90 sideways or 28 outward | bottom center, 36 h, 220 and 160 ms, no shadow, 48 | yes | `toast/toaster.tsx:49-76,103` |
| Avatar group | hold 160 ms and slide names each avatar; +N opens a sheet | hover; +N expands in place | yes | `avatar-group/avatar-group.tsx:149-155,247-265` |

### shadcn/ui components without a beUI counterpart

The 66 names on https://ui.shadcn.com/docs/components, compared with the slugs in `lib/registry.ts`.

| Group | shadcn component (nearest in beUI) |
|---|---|
| In your list | Textarea (PromptInput), Skeleton (table rows), Progress (FileUpload bar) |
| Forms | Field, Label, Input Group (all three partly inside Input, `input.tsx:44-61`), Native Select |
| Overlays | Alert Dialog (CenterMorphModal with `dismissible={false}`), Hover Card (Popover with `trigger="hover"`) |
| Navigation | Menubar, Navigation Menu |
| Actions | Button Group, Toggle, Toggle Group (Tabs `segment`) |
| Layout and text | Resizable, Scroll Area, Separator, Item, Empty, Kbd, Marker, Typography, Direction |
| Only a special case exists | Carousel (cylinder-carousel), Calendar (inside date-range-picker) |

## Not found

- Textarea, skeleton, progress, a separate label, or an alert dialog as beUI components: searched every slug in `lib/registry.ts`, plus `components/motion` and `components/agents`.
- beui-native versions of tooltip, popover, side drawer, combobox, textarea, skeleton or progress: not in `src/components`.
- Haptics or vibration in web beUI: no match in `components` or `lib`.
- Any statement that native's blue primary, 0.93 press or 12 pt select corners are deliberate. Its code says 0.93 matches the web (`button/button.types.ts:18`), but the web now uses 0.97.
- Not tried: rendered frame rate and look; whether the web switch thumb visibly stretches on press (`switch.tsx:91-99`); whether the dialog's height still morphs under reduced motion (`morphing-modal.tsx:155` is not gated).

## Questions for the user

1. Which primary colour: the web's near-black and white, or native's blue?
2. Should Flutter use the web's values or beui-native's touch values?
3. Where beUI ships two designs (Select, Popover, Dialog), which one is the reference?
4. May Flutter and egui drop blur, as beui-native does?
