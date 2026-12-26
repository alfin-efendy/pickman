---
id: ui-kit-foundation/71
type: story
title: "Tooltip in Svelte"
status: ready-for-agent
blocked_by: [36, 41, 47, 50, 60]
covers: [R12, R18, R19, R20]
areas: [web/tooltip, web/behavior/hover]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 71: Tooltip in Svelte

## Outcome

A Svelte application names a Button that shows only an icon with a Tooltip. Every one-line text of the kit that is cut shows itself whole in the same way. Demo path: run `bun run gallery web tooltip`, rest the pointer on the icon, then go through the page with Tab.

## Why

The button "Show key" in S2 needs a name that can be seen, and a cut text must stay readable. Spec: ui-kit-foundation R12, R18, R19, R20, and in components.md the sections 1 and 2 and the one on Tooltip. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/dropdown-menu.json`, `design/components/tooltip.json` and `design/components/toast.json` (from 36)
- `design/gallery/dropdown-menu.json`, `design/gallery/tooltip.json` and `design/gallery/toast.json` (from 36)
- `Presence` (from 60)
- `placed(trigger, side, align)` in the folder `shared` (from 60)
- `panelStack` in the folder `shared` (from 60)
- `Button` from `@pickman/svelte/button` (from 23)
- `cutText(text)` in the folder `shared` (from 23)
- `Typography` from `@pickman/svelte/typography` (from 50)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `moving(start, kind)` in the folder `theme` (from 10)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `tools/pictures/web.ts` (from 19)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 77, 88 and 91 build on it):
- `Tooltip` from `@pickman/svelte/tooltip`, with the options of its contract.
- `Hover` in the behaviour layer of the web turns pointer and focus events with their times into shown or hidden.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/tooltip.json`, when `bun run check web` runs, then it exits 0. Every case that names the web passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Svelte. Verify: the output of the command, and `bun run pictures web tooltip` without a difference.
- [ ] AC2 Given a pointer that rests on the trigger, then the Tooltip is there after 120 ms. It is there at once when the keyboard brings the focus, or when another Tooltip was there less than 300 ms ago. Verify: unit tests with times, and a browser test.
- [ ] AC3 Given a pointer that goes from the trigger to the Tooltip, then the Tooltip stays. It hides 120 ms after the pointer has left both, and at once when the trigger is pressed or loses the focus. Verify: unit tests with times, and a browser test.
- [ ] AC4 Given the Tooltip, then it enters with opacity and a scale from 0.97 in `d160` on `out`, and leaves with opacity in `d120`. Verify: a browser test.
- [ ] AC5 Given a Button, a Toggle Group, a Tab and a Badge whose text is cut, then the pointer shows the whole text as a Tooltip, and so does the focus of the keyboard on the first three. A text that fits shows none. Verify: a browser test in a narrow and in a wide parent.
- [ ] AC6 Given a Typography with `maxLines` whose text is cut, then the pointer shows the whole text. It takes no focus. Verify: a browser test.
- [ ] AC7 Given a Tooltip whose text equals the label of its trigger, then the text is announced once. Another text is announced as the description of the trigger. Verify: a browser test of the tree for screen readers.
- [ ] AC8 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/panels-desktop.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC9 The styles of Tooltip use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- A disabled trigger shows no Tooltip, because it reacts to nothing.
- A Tooltip in a Popover stands above the Popover, and Escape hides the Tooltip first. With a Dialog it is tested in 77.
- The trigger disappears while its Tooltip shows: the Tooltip goes too.
- The width of the window changes, and a text is no longer cut: it shows no Tooltip any more.
- A touch shows no Tooltip.

## Scope

Owns: Tooltip in Svelte, and the unit that watches the pointer.
Touches shared: the web line of `platforms` in `design/components/tooltip.json`, the generated files, and `cutText` in the folder `shared`, which every component with a one-line text uses. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: a card that opens under the pointer, which comes in wave 3. The closed Select gets the Tooltip of its cut text with 78. `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
