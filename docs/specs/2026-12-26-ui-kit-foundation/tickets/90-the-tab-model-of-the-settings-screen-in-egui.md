---
id: ui-kit-foundation/90
type: story
title: "The tab Model of the settings screen in egui"
status: ready-for-agent
blocked_by: [73, 83, 87]
covers: [R27, S2]
areas: [egui/gallery/settings/model]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 90: The tab Model of the settings screen in egui

## Outcome

The tab Model shows the connection, the key and the default model. A new provider connects again, and "Norrby" refuses the key. Demo path: run `bun run gallery egui settings`, open "Model", choose "Norrby", and watch the Badge and the error.

## Why

Here something loads, a Badge changes, a field has an error and a long list is searched, all on one screen. Spec: ui-kit-foundation R27, S2. `mockups/` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- The page `settings` of the gallery has the tabs `general`, `model` and `permissions`, each with three files of its own (from 87)
- Each state of a screen in the spec is one test and one example of the page `settings`, both named after screen and state, such as `S1 Too long` (from 87)
- `Select::new(options, &mut value)` (from 80)
- `Combobox::new(options, &mut value)` (from 83)
- `InputGroup::new()` (from 59)
- `Field::new(label)` (from 59)
- `Input::new(&mut value)` (from 56)
- `RadioGroup::new(items, &mut value)` (from 46)
- `Badge::new(label)` (from 49)
- `Tooltip::new(text)` (from 73)
- `Card::new()` (from 52)
- `Button::new(label)` (from 25)
- `tools/pictures/egui.ts` (from 21)

Produces: nothing that another ticket builds on.

## Acceptance criteria

- [ ] AC1 Given the tab opens, then it shows every text, value and order of S2. The Badge says "Connected" in `success`, the key is `hk-•••••••••7f2c`, and "kestrel-3-large-2026-11-preview", "Balanced" and `25.00` are set. Verify: the test `S2 Connected`.
- [ ] AC2 Given another provider, then for 1.5 s the Badge says "Connecting…" with a Spinner, and Model shows "Loading models…" and does not open. Everything else works. Another choice within that time starts the 1.5 s again. Then Model shows its earlier choice. Verify: the test `S2 Connecting`, with a clock.
- [ ] AC3 Given "Norrby", then after 1.5 s the Badge says "Not connected" in `destructive`, and the key has the error "Norrby refused this key just now. Replace it to go on." When another provider is then chosen, the error goes at once, and the earlier description stands. Verify: the test `S2 Refused`.
- [ ] AC4 Given "Replace" on a refused key, then the error goes at once and the earlier description stands. After 1.5 s the Badge says "Connected" and the description "Added just now." The key is the same, and the focus is still on the button. Verify: the test `S2 Keyboard replace`.
- [ ] AC5 Given `1.234` or nothing in the limit, when the field loses the focus, then the error "Enter an amount of 0 or more." shows. It goes as soon as the text is an amount. ` 12,5 ` becomes `12.50` and shows no error. Verify: the test `S2 Wrong limit`.
- [ ] AC6 Given `zzz` typed into Model, then the list says "No results". Verify: the test `S2 No match`.
- [ ] AC7 Given "Show key", then the key is `hk-sample-key-for-the-gallery-7f2c`, and the button and its Tooltip say "Hide key", with the icon `eyeOff`. A second press masks the key again. Verify: a test with the harness.
- [ ] AC8 Given the pictures of each state of S2, in light and in dark, then each was looked at beside `mockups/settings-desktop.png`, and the states Connecting and Refused beside `mockups/settings-states.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC9 The styles of the screen use only `DESIGN.md` tokens and the sizes that S2 names: no other literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The page `settings` of the gallery, driven as a user drives it: tests with the harness under the names of the criteria.

## Edge cases to pin

- "Replace" is pressed within the 1.5 s after "Norrby" was chosen: the connection ends in Connected, because "Replace" came last.
- The user goes to another tab within the 1.5 s: the connection goes on, and the tab shows its result later.
- `0` is an amount and becomes `0.00`. `-5` and `1,000.00` are none.
- The key is read-only: its text can be selected, and typing changes nothing.
- `mockups/settings-states.png` has an earlier text for the refused key, and its Badge has no Spinner. The texts of S2 count.

## Scope

Owns: the tab Model.
Touches shared: a component on this platform, where the screen shows a mistake in it.
Out of scope: a real connection to a provider, and the other two tabs (87 and 93).

## Open questions

None.
