---
id: ui-kit-foundation/10
type: story
title: "A Svelte application sets mode, accent and motion while it runs"
status: done
blocked_by: [03, 05, 06, 07]
covers: [R9, R10, R11, R12, R14, R25, S6]
areas: [web/theme, web/gallery]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 10: A Svelte application sets mode, accent and motion while it runs

## Outcome

One `<Theme>` at the root gives a Svelte application the colours, sizes, fonts and words of the kit and changes them while it runs. The web gallery opens with a page of all tokens and icons and a page of all springs and curves. Demo path: run `bun run gallery web tokens`, switch to dark, choose "Violet", and see the whole page change at once.

## Why

Every Svelte component reads its colours, its motion and its words from here. Spec: ui-kit-foundation R9, R10, R11, R12, R14, R25, S6. `research/` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- The names of a token on each platform: `--pm-color-primary-text` in CSS, `PmColors.light.primaryText` in Dart and `Colors::LIGHT.primary_text` in Rust (from 01)
- `DESIGN.md` at the root (from 03)
- `@pickman/svelte/fonts.css` (from 05)
- `IconName` and `iconPaths` in `web/svelte/src/tokens/icons.ts` (from 06)
- `Words` and `defaultWords` in `web/svelte/src/behavior/words.ts` (from 06)
- `accentFamily(fill, surfaces, mode)`, `contrast(a, b)` and `over(top, surface)` in `web/svelte/src/behavior/accent.ts` (from 01)
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` (from 07)
- `curveAt(points, share)`, in Rust `curve_at(points, share)` (from 07)
- `bun run gallery <web|flutter|egui> [page]` hands the page and the choices `--mode`, `--accent`, `--motion` and `--device` to `open(page, choices)` in `tools/gallery/<platform>.ts` (from 02)

Produces (exact, because 20 tickets build on it):
- `Theme` and `getTheme()` from `@pickman/svelte/theme`. `Theme` takes `mode`, `primary`, `motion`, `words` and `fonts`. `getTheme()` gives `mode`, `reduced`, `colors` and `words` as they are in force, with `system` resolved.
- `moving(start, kind)` in the folder `theme` holds a number in `value`. `to(target, transition)` sends it on, and `jump(target)` sets it. `kind` is `place` for a position, a size or a scale, and `look` for an opacity or a colour. Under reduced motion `place` jumps. At rest it asks for no frame.
- `looping(values, duration, curve)` in the folder `theme` holds a number that goes through `values` again and again. The curve runs once between two of them. Under reduced motion it rests at the last value, unless `keep` stands behind it.
- `report(place, message)` in the folder `theme` writes one line that starts with `pickman:`, once for each place, in development builds only.
- `Icon` from `@pickman/svelte/theme`, as in `<Icon name="eye" />`. It takes the colour of the text around it.
- `bun run gallery web [page]` opens the gallery at that page, through `tools/gallery/web.ts`. `--mode`, `--accent` and `--motion` set its three switches. A page is one folder in `web/gallery/src/pages/`, found by its place. The page `tokens` has the examples `colors`, `text`, `sizes`, `shadows` and `icons`. The page `motion` has `springs` and `curves`, which move for ever.

## Acceptance criteria

- [ ] AC1 Given `mode` is `system`, the system is dark and JavaScript is off, when a page rendered on a server opens, then its first paint has the dark colours. The variables stand in the head of the page. Verify: a browser test with JavaScript off, once in light and once in dark.
- [ ] AC2 Given an open page with an element that fades its fill in `d160`, when `mode` or `primary` changes, then every colour has its new value in the next frame and no transition runs. Verify: a browser test that reads the colours one frame after the change.
- [ ] AC3 Given `primary` set to `#0285f7`, then `--pm-color-primary-fill` is `#0285f7` and `--pm-color-primary-on` is `#000000`. Given a pair, then light and dark take one colour each. Verify: a unit test of the variables.
- [ ] AC4 Given `primary` set to a colour with transparency or to a text that is no colour, then the last valid accent stays and `report` writes one line. Verify: a unit test.
- [ ] AC5 Given `motion` is `reduced`, then a `moving` value of the kind `place` is at its target in the next frame, and one of the kind `look` takes its time. When `motion` turns to `reduced` in the middle of a movement, a value of the kind `place` jumps to its end. Verify: unit tests with a clock of their own.
- [ ] AC6 Given a loop through 1, 0.4 and 1 over 1400 ms, then it is at 1, 0.4 and 1 after 0, 700 and 1400 ms, and begins again. Under reduced motion it rests at 1, and with `keep` it goes on. Verify: a unit test with a clock of its own.
- [ ] AC7 Given `fonts` with another family for `sans`, then every text style but `code` uses it. Verify: a browser test on the token page.
- [ ] AC8 Given `bun run gallery web tokens --mode dark --accent violet`, then the page shows every token and the 14 icons in these settings. The page `motion` shows the seven springs and the three curves in motion. Both pages carry the three switches. Without a name, the gallery opens on the list of all pages. Verify: a browser test that opens both pages by name, and the list.
- [ ] AC9 The styles of the two pages use only `DESIGN.md` tokens: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

A page in a real browser through Playwright, and `moving` as a unit with a clock of its own.

## Edge cases to pin

- The system changes between light and dark while the page is open and `mode` is `system`: the page follows.
- The user sets his browser to twice the text size: everything in `rem` follows.
- Two pages rendered on one server at the same time have two themes. No state stands in a module.
- Two checkouts open their galleries at the same time, so the server of the gallery takes a free port.
- A `moving` value that gets a new target on its way goes on without a jump.

## Scope

Owns: the folder `theme` of the Svelte package and the frame of the web gallery.
Touches shared: none.
Out of scope: pages of components (16), pictures (19) and the settings screen (85).

## Hints (may be stale)

- Svelte's own `Spring` has no mass and depends on the refresh rate of the screen, so it cannot take the springs of the kit (`research/svelte-native.md`).
- A switch of the mode changes only `color-scheme`, because every colour is one `light-dark()` value.

## Open questions

None.
