---
id: ui-kit-foundation/11
type: story
title: "A Flutter application sets mode, accent and motion while it runs"
status: done
blocked_by: [03, 05, 06, 07]
covers: [R9, R10, R12, R14, R25, S6]
areas: [flutter/theme, flutter/gallery]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 11: A Flutter application sets mode, accent and motion while it runs

## Outcome

One `PmTheme` around a Flutter application gives it the colours, sizes, fonts and words of the kit and changes them while it runs. The Flutter gallery opens with a page of all tokens and icons and a page of all springs and curves. Demo path: run `bun run gallery flutter tokens`, switch to dark, choose "Violet", and see the whole page change at once.

## Why

Every Flutter component reads its colours, its motion and its words from here. Spec: ui-kit-foundation R9, R10, R12, R14, R25, S6. `research/` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- The names of a token on each platform: `--pm-color-primary-text` in CSS, `PmColors.light.primaryText` in Dart and `Colors::LIGHT.primary_text` in Rust (from 01)
- `DESIGN.md` at the root (from 03)
- The Flutter package `pickman` declares the families `Inter` and `JetBrains Mono` (from 05)
- `PmIcons` (from 06)
- `PmWords` (from 06)
- `accentFamily(fill, surfaces, mode)` in Dart and `accent_family(fill, surfaces, mode)` in Rust (from 07)
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` (from 07)
- `curveAt(points, share)`, in Rust `curve_at(points, share)` (from 07)
- `bun run gallery <web|flutter|egui> [page]` hands the page and the choices `--mode`, `--accent`, `--motion` and `--device` to `open(page, choices)` in `tools/gallery/<platform>.ts` (from 02)
- The entry files of the packages already name every module of this plan, each with an empty file behind it (from 01)

Produces (exact, because 20 tickets build on it):
- `PmTheme` and `PmTheme.of(context)`. `PmTheme` takes `mode`, `primary`, `motion`, `words`, `fonts` and `child`. `PmTheme.of(context)` gives the groups `colors`, `space`, `radius`, `text`, `shadow` and `motion`, and `mode`, `reduced` and `words` as they are in force.
- `MovingValue(vsync, start, kind)` in the folder `theme` holds a number that its listeners hear. `to(target, transition)` sends it on, and `jump(target)` sets it. `kind` is `place` for a position, a size or a scale, and `look` for an opacity or a colour. The widget sets its property `reduced` from `PmTheme.of(context)` where it draws, and `place` then jumps. At rest it schedules no frame.
- `LoopingValue(vsync, values, duration, curve)` in the folder `theme` goes through `values` again and again. The curve runs once between two of them. With `reduced` it rests at the last value, unless `keep` is set.
- `report(place, message)` in the folder `theme` writes one line that starts with `pickman:`, once for each place, in debug builds only. It never throws.
- `PmIcon(PmIcons.eye)` draws an icon in the colour of the text around it.
- `bun run gallery flutter [page]` opens the gallery at that page as a Windows window, through `tools/gallery/flutter.ts`. With `--device` it opens on the Android device that is connected. `--mode`, `--accent` and `--motion` set its three switches. The page `tokens` has the examples `colors`, `text`, `sizes`, `shadows` and `icons`. The page `motion` has `springs` and `curves`, which move for ever.

## Acceptance criteria

- [ ] AC1 Given `mode` is `system`, when the platform changes between light and dark, then the next frame has the other colours. Verify: a widget test that changes the brightness of the platform.
- [ ] AC2 Given a widget that fades its fill in `d160`, when `mode` or `primary` changes, then every colour has its new value in the next frame. Verify: a widget test that reads the colours one frame after the change.
- [ ] AC3 Given `primary` set to `#0285f7`, then `colors.primaryFill` is that colour and `colors.primaryOn` is black. Given a pair, then light and dark take one colour each. Given a colour with transparency, then the last valid accent stays and `report` writes one line. Verify: unit tests of the theme.
- [ ] AC4 Given `motion` is `system` and the platform sets "reduce motion" or "disable animations", then `reduced` is true. Verify: one widget test for each of the two settings.
- [ ] AC5 Given reduced motion, then a `MovingValue` of the kind `place` is at its target in the next frame, and one of the kind `look` takes its time. When it turns on in the middle of a movement, a value of the kind `place` jumps to its end. Verify: widget tests.
- [ ] AC6 Given a loop through 1, 0.4 and 1 over 1400 ms, then it is at 1, 0.4 and 1 after 0, 700 and 1400 ms, and begins again. Under reduced motion it rests at 1, and with `keep` it goes on. Verify: a widget test.
- [ ] AC7 Given a text scale of 2, then every text style is twice as large. Given `fonts` with another family for `sans`, then every style but `code` uses it. Verify: widget tests on the token page.
- [ ] AC8 Given `bun run gallery flutter tokens --mode dark --accent violet`, then the page shows every token and the 14 icons in these settings. The page `motion` shows the seven springs and the three curves in motion. Both pages carry the three switches. Without a name, the gallery opens on the list of all pages. Verify: a widget test that opens both pages by name, and the list. A manual start as a Windows window.
- [ ] AC9 Given `flutter/gallery`, then `flutter build apk --debug` ends with exit code 0. Verify: the output of the build.
- [ ] AC10 The styles of the two pages use only `DESIGN.md` tokens: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

Widget tests with `flutter_test`, and `MovingValue` as a unit.

## Edge cases to pin

- The text scale and the two settings for reduced motion are read where a widget draws, so a change shows at once.
- The system bars take the mode of the theme in the gallery.
- A theme above the Navigator reaches every route and every overlay.
- A `MovingValue` that gets a new target on its way goes on without a jump.

## Scope

Owns: the folder `theme` of the Flutter package and the frame of the Flutter gallery with its Android, iOS and Windows projects.
Touches shared: none.
Out of scope: pages of components (17), pictures (20) and the settings screen (86).

## Hints (may be stale)

- `MediaQuery.disableAnimationsOf` answers for Android and `reduceMotionOf` for iOS (`research/flutter-native.md`).
- `AnimationController.unbounded` lets a spring pass its target. The ordinary controller cuts it off.
- Tests need the fonts through one `flutter_test_config.dart`. Without them letters are drawn as boxes.
- The first Android build downloads Gradle, and Gradle takes up to 8 GB of memory. Run one build at a time.

## Open questions

None.
