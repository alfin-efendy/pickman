---
id: ui-kit-foundation/63
type: story
title: "Text in a Flutter field can be selected, cut, copied and pasted by touch"
status: done
blocked_by: [55, 61]
covers: [R18, R20, R21, R22]
areas: [flutter/shared/text-selection]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/5"
---

# 63: Text in a Flutter field can be selected, cut, copied and pasted by touch

## Outcome

A user selects text in a field with his finger, moves both ends with handles, and cuts, copies, pastes or selects everything from a small toolbar in the look of the kit. Demo path: run `bun run gallery flutter input` on Android, press long on a word, drag a handle, and press "Copy".

## Why

Flutter has no text field outside Material and Cupertino, so the kit has to bring what a phone's user expects. Spec: ui-kit-foundation R18, R20, R21, R22. `contracts/components.md` and `research/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/input.json`, `design/components/textarea.json`, `design/components/input-group.json` and `design/components/field.json` (from 34)
- `look.g.dart` in the folder of a component (from 14)
- `PmInput` (from 55)
- `PmTextarea` (from 55)
- `placePanel(trigger, panel, window, side, align)` (from 61)
- `Pressable` in the folder `shared` (from 24)
- `PmTheme` and `PmTheme.of(context)` (from 11)
- `PmWords` (from 06)
- `tools/pictures/flutter.ts` (from 20)

Produces (exact):
- Every text field of the kit in Flutter has handles and a toolbar, on Android, Windows and iOS. A later text field gets them by building on `PmInput`.

## Acceptance criteria

- [ ] AC1 Given a word, when it is tapped twice or pressed long, then it is selected, both handles show, and the toolbar stands 8 above the selection. Verify: widget tests for both gestures.
- [ ] AC2 Given a selection, when one handle is dragged, then that end follows the finger and the other end stays. The press area of a handle is at least 48 by 48. Verify: a widget test.
- [ ] AC3 Given an ordinary field, then the toolbar has "Cut", "Copy", "Paste" and "Select all" from the words of the theme. It shows only what can act: "Copy" and "Select all" with `readOnly`, no "Cut" and "Copy" for a password, and no "Paste" with an empty clipboard. Verify: one widget test for each of the four fields.
- [ ] AC4 Given iOS from the version that has it, then an ordinary field shows the menu of the system in place of the toolbar. A read-only field shows the toolbar of the kit there too, because the system has no menu for it. Verify: widget tests with the platform iOS and with `supportsShowingSystemContextMenu` in `MediaQuery`.
- [ ] AC5 Given a tap elsewhere, typing, or a scroll that takes the selection out of view, then handles and toolbar are gone. Verify: one widget test for each.
- [ ] AC6 Given the toolbar and the handles, then they look as the section Input of `components.md` says: drops of 20 in `primary.outline`, and a panel in one row with text `label`. Verify: the pictures of the example `selection` in light and in dark.
- [ ] AC7 The styles of the handles and the toolbar use only `DESIGN.md` tokens and values from `input.json`: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

Widget tests with gestures on `PmInput` and `PmTextarea`.

## Edge cases to pin

- No room above the selection: the toolbar stands below it.
- The two ends of a selection are dragged past each other.
- A selection over several lines in a Textarea has its handles on the first and on the last line.
- The mouse on Windows selects by dragging and shows no handles.
- A magnifier is left out (decision D48).

## Scope

Owns: the handles, the toolbar and the gestures of a text field in Flutter.
Touches shared: Input and Textarea in Flutter, which take the gestures from here.
Out of scope: selecting plain text (decision D90), and a toolbar for the web or egui.

## Hints (may be stale)

- `TextSelectionGestureDetectorBuilder` and `SystemContextMenu` are in the widgets layer. Without a `contextMenuBuilder`, no menu shows (`research/flutter-native.md`).

## Open questions

None.
