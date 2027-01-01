---
id: ui-kit-foundation/57
type: story
title: "Input Group and Field in Svelte"
status: done
blocked_by: [44, 47, 54]
covers: [R18, R19, R20]
areas: [web/input-group, web/field, web/shared/field-error]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/5"
---

# 57: Input Group and Field in Svelte

## Outcome

A Svelte application ties a label, a control, a help text and an error together with Field. With Input Group it puts texts, icons and buttons into the frame of an Input. Demo path: run `bun run gallery web field`, leave the field "Daily limit" empty, and read the error in place of the description.

## Why

Every form of the settings screen is made of fields, and its key and its limit are Input Groups. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Input Group and Field. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/input.json`, `design/components/textarea.json`, `design/components/input-group.json` and `design/components/field.json` (from 34)
- `design/gallery/input.json`, `design/gallery/textarea.json`, `design/gallery/input-group.json` and `design/gallery/field.json` (from 34)
- `TextFrame` in the folder `shared` (from 54)
- `inputGroupScope()` in the folder `shared` (from 54)
- `Input` from `@pickman/svelte/input` (from 54)
- `Textarea` from `@pickman/svelte/textarea` (from 54)
- `RadioGroup` from `@pickman/svelte/radio-group` (from 44)
- `Checkbox` from `@pickman/svelte/checkbox` (from 44)
- `Label` from `@pickman/svelte/label` (from 44)
- `Toggle` from `@pickman/svelte/toggle` (from 38)
- `ToggleGroup` from `@pickman/svelte/toggle-group` (from 38)
- `Button` from `@pickman/svelte/button` (from 23)
- `Switch` from `@pickman/svelte/switch` (from 23)
- `fieldScope()` in the folder `shared` (from 23)
- A control takes `id`, which goes to the element that takes the focus and not to the outermost one (from 23)
- `announce(text, role)` in the folder `shared` (from 47)
- `Icon` from `@pickman/svelte/theme` (from 10)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `moving(start, kind)` in the folder `theme` (from 10)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `tools/pictures/web.ts` (from 19)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 6 tickets build on it):
- `InputGroup` from `@pickman/svelte/input-group`, with the options of its contract.
- `Field` from `@pickman/svelte/field`, with the options of its contract.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/input-group.json` and `design/components/field.json`, when `bun run check web` runs, then it exits 0. Every case that names the web passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Svelte. Verify: the output of the command, and `bun run pictures web input-group` and `bun run pictures web field` without a difference.
- [ ] AC2 Given an Input Group, when its Input has the focus, then the frame shows the focus line. When a Button inside has the focus, then the Button shows its own line and the frame does not. Verify: a browser test.
- [ ] AC3 Given an end that holds Buttons, then it has the padding 4 and a gap of 4. Given an end with a text or an icon, then it has 16 and a gap of 8. Verify: a browser test that compares the places.
- [ ] AC4 Given a disabled Input in an Input Group, then its Buttons do nothing, and the whole frame is drawn at `opacity.disabled` once. Verify: a browser test.
- [ ] AC5 Given a Field with a Radio Group, a Toggle Group, an Input and a Textarea in turn, then the control is announced with the label of the Field. A Checkbox, a Switch and a Toggle keep their own label. Verify: a browser test of the tree for screen readers.
- [ ] AC6 Given an error that appears, then it enters with opacity and from 4 above in `d200` on `out`, and takes the place of the description. When it goes, the description is back in the next frame. Verify: a browser test at 0, 100 and 200 ms.
- [ ] AC7 Given a Field with an error around a Switch, a Toggle or a Toggle Group, then the control is announced as invalid and looks as before. Verify: a browser test.
- [ ] AC8 Given an error that appears while the focus goes to the control, then it is announced once, with the control. Without the focus it is announced once by itself, with the role status. Verify: a browser test.
- [ ] AC9 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC10 The styles of Input Group and Field use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- A disabled Field dims once: what stands inside is not dimmed a second time.
- Around a Radio Group the gap is 12, around every other control 6.
- The description is "139 of 2,000 characters": it changes while the user types, its digits have equal width, and it is not announced again at every letter.
- A Field inside a Dialog and one in a Card look the same.
- Several fields stand 20 apart because the application stacks them. Field adds no distance of its own.
- The ids that tie the parts together are the same on the server and in the browser.

## Scope

Owns: Input Group and Field in Svelte, and what a Field gives to its control.
Touches shared: the web line of `platforms` in `design/components/input-group.json` and `design/components/field.json`, the generated files, and the shared part that hands on what a Field gives. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: checking a value, and stacking several fields. The controls read what a Field gives already. `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
