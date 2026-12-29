---
id: ui-kit-foundation/44
type: story
title: "Checkbox, Radio Group and Label in Svelte"
status: ready-for-agent
blocked_by: [32, 38]
covers: [R18, R19, R20]
areas: [web/checkbox, web/radio-group, web/label, web/shared/choice-row]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 44: Checkbox, Radio Group and Label in Svelte

## Outcome

A Svelte application uses Checkbox for choices of their own and Radio Group for one of a few, both with a press on the whole row. A Label names a control that stands elsewhere, and a press on it reaches that control. Demo path: run `bun run gallery web radio-group`, press ArrowDown on "Quick", and watch the dot glide to "Balanced".

## Why

Thinking in S2, the permissions of S3 and "Where" in S4 are made of these. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and those on Checkbox, Radio Group and Label. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/checkbox.json`, `design/components/radio-group.json` and `design/components/label.json` (from 32)
- `design/gallery/checkbox.json`, `design/gallery/radio-group.json` and `design/gallery/label.json` (from 32)
- `nextInGroup(entries, active, key, options)` (from 38)
- `pressable(options)` in the folder `shared` (from 23)
- `fieldScope()` in the folder `shared` (from 23)
- A control takes `id`, which goes to the element that takes the focus and not to the outermost one (from 23)
- `Switch` from `@pickman/svelte/switch` (from 23)
- `report(place, message)` in the folder `theme` (from 10)
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` (from 07)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `moving(start, kind)` in the folder `theme` (from 10)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `tools/pictures/web.ts` (from 19)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 57, 64, 88 and 91 build on it):
- `Checkbox` from `@pickman/svelte/checkbox`, with the options of its contract.
- `RadioGroup` from `@pickman/svelte/radio-group`, with the options of its contract.
- `Label` from `@pickman/svelte/label`, with the options of its contract.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/checkbox.json`, `design/components/radio-group.json` and `design/components/label.json`, when `bun run check web` runs, then it exits 0. Every case that names the web passes, the sweeps find no fault on the pages, and each has accepted pictures and a documentation page with an example in Svelte. Verify: the output of the command, and `bun run pictures web checkbox`, `bun run pictures web radio-group` and `bun run pictures web label` without a difference.
- [ ] AC2 Given a box that is checked, then its mark enters with opacity and with a scale from 0.5 in `d160`, and draws itself in `d300` after 40 ms. When it is unchecked, the mark leaves with opacity and a scale back to 0.5 in `d160`. Verify: a browser test at 0, 40, 160 and 340 ms.
- [ ] AC3 Given a choice that goes from one ring to another, then the dot glides on `glide`. The first dot of a group appears at its ring with a scale from 0.5 in `d160`. Verify: a browser test.
- [ ] AC4 Given a pressed row, then only the square or the ring shrinks to 0.92. The focus line stands around the square or the ring, not around the row. Verify: a browser test.
- [ ] AC5 Given a checked box with an error, then its line is in `destructive.outline` and its fill stays `primary.fill`. In a Radio Group every ring has that line. Verify: a browser test.
- [ ] AC6 Given a Label for a Switch, when it is pressed, then the Switch gets the focus and changes. Given one for a Radio Group, then the chosen item gets the focus and nothing changes. Verify: a browser test.
- [ ] AC7 Given a control with a `label` and a Label that names it, then it is announced with the text of the Label. Given neither of them and no Field, then `report` writes one line. Verify: a browser test of the tree for screen readers.
- [ ] AC8 Given a field scope with a label, an error, `required` and `disabled`, then a Radio Group takes the label and a Checkbox keeps its own. Both are announced with the rest, show the line of an error, and are disabled. Verify: a browser test that sets the scope itself.
- [ ] AC9 Given a Checkbox and a Radio Group with a `name` in a form, then the form sends the value of a checked box and of the chosen item, and a reset brings back the first state. Verify: a browser test.
- [ ] AC10 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC11 The styles of Checkbox, Radio Group and Label use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- A label in two lines: the square stays centred on the first line.
- A press on a mixed box that is already checked fires `onMixedChange` and not `onCheckedChange`.
- Space does not scroll the page.
- Firefox and Safari press a control twice when it sits inside its own `<label>`. The box must change once.
- Without JavaScript a checked box shows its mark.

## Scope

Owns: Checkbox, Radio Group and Label in Svelte, and the row that they share.
Touches shared: the web line of `platforms` in `design/components/checkbox.json`, `design/components/radio-group.json` and `design/components/label.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: the case of Label with an Input (64), and Field itself (57). `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
