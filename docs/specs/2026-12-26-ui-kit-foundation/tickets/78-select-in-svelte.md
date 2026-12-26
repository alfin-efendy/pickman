---
id: ui-kit-foundation/78
type: story
title: "Select in Svelte"
status: ready-for-agent
blocked_by: [37, 47, 54, 65, 71]
covers: [R18, R19, R20]
areas: [web/select, web/shared/list, web/shared/list-frame]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 78: Select in Svelte

## Outcome

A Svelte application offers one choice of a few with Select. The list unrolls out of its trigger, shows the chosen row and rolls up again. Arrow keys and letters lead through it. Demo path: run `bun run gallery web select`, press the trigger, and watch the list unroll. Then press "l" on the closed Select.

## Why

Text size in S1 and Provider in S2 are a Select, and Combobox uses its list. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Select. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/select.json` and `design/components/combobox.json` (from 37)
- `design/gallery/select.json` and `design/gallery/combobox.json` (from 37)
- `TextFrame` in the folder `shared` (from 54)
- `Rows` in the folder `shared` (from 65)
- `typeAhead(labels, active, letters)` (from 65)
- `Exchange` in the folder `shared` (from 47)
- `Presence` (from 60)
- `Panel` in the folder `shared` (from 60)
- `placed(trigger, side, align)` in the folder `shared` (from 60)
- The sweep for leaks in `bun run check web` opens and closes the panel of every page whose contract has the option `open` 200 times (from 60)
- `cutText(text)` in the folder `shared` (from 23)
- `fieldScope()` in the folder `shared` (from 23)
- A control takes `id`, which goes to the element that takes the focus and not to the outermost one (from 23)
- `Spinner` from `@pickman/svelte/spinner` (from 16)
- `Icon` from `@pickman/svelte/theme` (from 10)
- `report(place, message)` in the folder `theme` (from 10)
- `springAt(spring, start, ms)`, in Rust `spring_at(spring, start, ms)` (from 07)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `moving(start, kind)` in the folder `theme` (from 10)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `tools/pictures/web.ts` (from 19)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 81, 84, 85 and 88 build on it):
- `Select` from `@pickman/svelte/select`, with the options of its contract.
- `ListPanel` in the folder `shared` is the list of Select and Combobox: it unrolls out of its trigger, rolls up again and holds the rows.
- `ListFrame` in the folder `shared` is the closed control of Select and Combobox: the frame of an Input with the chevron or the Spinner at its end. Its corners follow the list.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/select.json`, when `bun run check web` runs, then it exits 0. Every case that names the web passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Svelte. Verify: the output of the command, and `bun run pictures web select` without a difference.
- [ ] AC2 Given a press on the trigger, then the list unrolls on `unroll`. At a progress of 0, 0.12, 0.2, 0.4 and 1 its height, its opacity, its distance and the four corners at the gap have the values of the section Select in `components.md`. At the end the chevron has turned by 180 degrees. Verify: a browser test at the five moments.
- [ ] AC3 Given an open list that closes, then it goes the same way back in `d160` on `out`. Given a list that a key opens, then it stands complete in the first frame. Verify: a browser test.
- [ ] AC4 Given a field scope with a label, an error, `required` and `disabled`, then the closed control takes the label. It is announced with the rest, shows the line of an error, and is disabled. Verify: a browser test that sets the scope itself.
- [ ] AC5 Given 30 options with the twentieth chosen, when the list opens, then that row is in view and has the focus. PageUp moves ten rows back, and ArrowDown on the last row stays there. When the list closes, the control has the focus again. Verify: a browser test.
- [ ] AC6 Given a new choice, then its label enters from 8 below with opacity in `d200`, and the old one leaves in `d120`. Verify: a browser test at 0, 60 and 200 ms.
- [ ] AC7 Given `loading` that turns on, then a Spinner of 16 takes the place of the chevron, and the placeholder the place of the value. The control keeps its focus. Verify: a browser test.
- [ ] AC8 Given a label that is longer than the list is wide, then its row wraps, with 6 above and below the text. The closed control ends it with an ellipsis and shows it whole as a Tooltip. Verify: a browser test in a narrow parent.
- [ ] AC9 Given a Select with a `name` in a form, then the form sends the value of the chosen option, and a reset brings back the first choice. Verify: a browser test.
- [ ] AC10 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/overlay-motion.png` and `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC11 The styles of Select use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- An empty list opens and shows "No results". Enter does nothing there.
- A `value` that no option has: the placeholder shows, no value is announced, and development builds report it. Of two options with one `value` the first one counts, and that is reported too.
- Every key skips a disabled option, and so does type-ahead. The label of a group is no option.
- Under reduced motion the list or the card stands in its place at once, and its opacity still moves.
- An error that appears moves the closed control sideways once, as in an Input.
- No room below: the list stands above its trigger and unrolls upwards. The corners that change are those at the gap.
- It opens again while it rolls up: it turns round from where it is.
- At a text size of 200% the corners of the trigger return to half of its new height.
- Right after the list has opened, letting go of the same press must not choose a row.

## Scope

Owns: Select in Svelte, and the list and the closed control that Combobox shares.
Touches shared: the web line of `platforms` in `design/components/select.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: typing into the control (81), and a smaller size (decision D40). `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- A row that gets the focus also scrolls the page, unless `focus()` is called with `preventScroll`.

## Open questions

None.
