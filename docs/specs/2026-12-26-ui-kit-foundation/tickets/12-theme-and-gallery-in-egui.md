---
id: ui-kit-foundation/12
type: story
title: "An egui application sets mode, accent and motion while it runs"
status: done
blocked_by: [03, 05, 06, 07]
covers: [R9, R10, R12, R14, R25, S6]
areas: [egui/theme, egui/gallery]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 12: An egui application sets mode, accent and motion while it runs

## Outcome

One `Theme` value gives an egui application the colours, sizes, fonts and words of the kit and changes them while it runs. What the application has set in egui itself stays as it is. The egui gallery opens with a page of all tokens and icons and a page of all springs and curves. Demo path: run `bun run gallery egui tokens`, switch to dark, choose "Violet", and see the whole page change at once.

## Why

Every egui component reads its colours, its motion and its words from here. Spec: ui-kit-foundation R9, R10, R12, R14, R25, S6. `research/` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- The names of a token on each platform: `--pm-color-primary-text` in CSS, `PmColors.light.primaryText` in Dart and `Colors::LIGHT.primary_text` in Rust (from 01)
- `DESIGN.md` at the root (from 03)
- `pickman_tokens::fonts::INTER` and `pickman_tokens::fonts::JETBRAINS_MONO` (from 05)
- `Icon`, an enum with one variant for each icon (from 06)
- `Words`, a struct with 11 fields (from 06)
- `accentFamily(fill, surfaces, mode)` in Dart and `accent_family(fill, surfaces, mode)` in Rust (from 07)
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` (from 07)
- `curveAt(points, share)`, in Rust `curve_at(points, share)` (from 07)
- `bun run gallery <web|flutter|egui> [page]` hands the page and the choices `--mode`, `--accent`, `--motion` and `--device` to `open(page, choices)` in `tools/gallery/<platform>.ts` (from 02)
- The entry files of the packages already name every module of this plan, each with an empty file behind it (from 01)

Produces (exact, because 19 tickets build on it):
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui`. `Theme::of(ctx)` gives the groups `colors`, `space`, `radius`, `text`, `shadow` and `motion`, and `mode`, `reduced` and `words` as they are in force.
- `moving(ctx, id, target, transition, kind)` in the module `theme` gives the value for this frame and asks for the next one while it moves. `kind` is `Place` for a position, a size or a scale, and `Look` for an opacity or a colour. Under reduced motion `Place` jumps.
- `looping(ctx, id, values, duration, curve)` in the module `theme` gives the value for this frame while it goes through `values` again and again, and asks for the next frame. The curve runs once between two of them. Under reduced motion it rests at the last value, unless `keep` is set.
- `report(ctx, place, message)` in the module `theme` writes one line that starts with `pickman:`, once for each place, in debug builds only.
- `paint_icon(ui, Icon::Eye, rect, color)` in the module `theme` draws an icon.
- `soft_shadow(shadow, rect, radius)` in the module `theme` gives the shapes that come near a shadow of the tokens, also with a negative spread.
- `bun run gallery egui [page]` opens the gallery at that page, through `tools/gallery/egui.ts`. `--mode`, `--accent` and `--motion` set its three switches. The page `tokens` has the examples `colors`, `text`, `sizes`, `shadows` and `icons`. The page `motion` has `springs` and `curves`, which move for ever.

## Acceptance criteria

- [ ] AC1 Given an application with its own style and its own fonts, when `theme.apply(ctx)` runs, then the style of egui and the families of the application are the same as before. Verify: a test that compares both before and after.
- [ ] AC2 Given `mode` is `system`, when egui reports the other theme of the system, then the next frame has the other colours. Verify: a test with egui_kittest.
- [ ] AC3 Given a shape that fades its fill in `d160`, when `mode` or `primary` changes, then every colour has its new value in the next frame. Verify: a test that reads the shapes one frame after the change.
- [ ] AC4 Given `primary` set to `#0285f7`, then `colors.primary_fill` is that colour and `colors.primary_on` is black. Given a pair, then light and dark take one colour each. Given a colour with transparency, then the last valid accent stays and `report` writes one line. Verify: unit tests of the theme.
- [ ] AC5 Given `motion` is `reduced`, then `moving` gives the target of the kind `Place` in the next frame, and the kind `Look` takes its time. With `system`, motion is on, because egui does not know the setting of the system. Verify: tests with steps of 0.25 s.
- [ ] AC6 Given a loop through 1, 0.4 and 1 over 1400 ms, then it is at 1, 0.4 and 1 after 0, 700 and 1400 ms, and begins again. Under reduced motion it rests at 1 and asks for no frame, and with `keep` it goes on. Verify: a test with steps that are counted.
- [ ] AC7 Given a zoom factor of 2, then every text and every control of the token page is twice as large. Given `fonts` with another family for `sans`, then every style but `code` uses it. Verify: tests on the token page.
- [ ] AC8 Given `bun run gallery egui tokens --mode dark --accent violet`, then the page shows every token and the 14 icons in these settings. The page `motion` shows the seven springs and the three curves in motion. Both pages carry the three switches. Without a name, the gallery opens on the list of all pages. Verify: a test that opens both pages by name, and the list. A manual start.
- [ ] AC9 The styles of the two pages use only `DESIGN.md` tokens: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The gallery in the harness of egui_kittest, and `moving` with steps of 0.25 s.

## Edge cases to pin

- A frame that is drawn twice has the same time, so the value must not advance twice.
- A value whose id is not asked for any more is forgotten.
- Icons have open lines with round ends, which egui does not draw by itself.
- Each weight of Inter needs a family of its own.

## Scope

Owns: the module `theme` of `pickman-egui` and the frame of the egui gallery.
Touches shared: none.
Out of scope: pages of components (18), pictures (21) and the settings screen (87).

## Hints (may be stale)

- egui 0.38 brings no font of its own, and the harness panics at the first letter without one.
- A shadow of egui has a spread of 0 or more. Several blurred rectangles, one of them smaller, come near a negative one (`research/egui-native.md`).
- `egui_kittest` finds a software renderer on Windows, and six runs gave the same picture.

## Open questions

None.
