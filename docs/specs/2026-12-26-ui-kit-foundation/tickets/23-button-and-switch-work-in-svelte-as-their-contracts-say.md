---
id: ui-kit-foundation/23
type: story
title: "Button and Switch work in Svelte as their contracts say"
status: done
blocked_by: [19, 22]
covers: [R18, R19, R20]
areas: [web/button, web/switch, web/shared/press, web/shared/cut-text, web/shared/field-scope]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 23: Button and Switch work in Svelte as their contracts say

## Outcome

A Svelte application uses Button and Switch by mouse, by touch and by keyboard, in every variant and size. Demo path: run `bun run gallery web button`, press each Button with the mouse and with Enter, then open the page `switch` and turn a Switch on with Space.

## Why

These two carry the states, the press and the focus line that every later control uses. Spec: ui-kit-foundation R18, R19, R20. `contracts/components.md` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/button.json`, `design/components/switch.json` and `design/components/spinner.json` (from 04)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Rest<ButtonOptions>` (from 13)
- `moving(start, kind)` in the folder `theme` (from 10)
- `Icon` from `@pickman/svelte/theme` (from 10)
- `report(place, message)` in the folder `theme` (from 10)
- The runner of the web runs every case of every contract with `"web": true` in `bun run check web` (from 16)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `Spinner` from `@pickman/svelte/spinner` (from 16)
- The sweeps of the web in `bun run check web` go over every page of the gallery: rest, text at 200% and the page without JavaScript (from 19)
- `tools/pictures/web.ts` (from 19)
- `docs/components/<component>.md` (from 22)

Produces (exact, because 19 tickets build on it):
- `Button` from `@pickman/svelte/button`, with the options of its contract.
- `Switch` from `@pickman/svelte/switch`, with the options of its contract.
- `pressable(options)` in the folder `shared` gives an element the states hover, pressed and focus of section 1 of `components.md`, as attributes such as `data-state-pressed`. It also gives the press on letting go inside, the press scale and the press area.
- `cutText(text)` in the folder `shared` ends a one-line text with an ellipsis and knows whether it is cut. 71 adds the Tooltip there, for every component at once.
- `fieldScope()` in the folder `shared` gives a control what a Field around it sets: label, description, error, `required` and `disabled`. Without a Field it is empty. A control that is disabled from there does not dim itself, because the Field dims once.
- A control takes `id`, which goes to the element that takes the focus and not to the outermost one. `control` of a Label takes the same text.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `button.json` and `switch.json`, when `bun run check web` runs, then every case of both contracts passes, the sweeps find no fault on both pages, and both have accepted pictures of every example and an example on their documentation page. Verify: the output of the command, and `bun run pictures web button` and `bun run pictures web switch`.
- [ ] AC2 Given a finger on a touch screen, then a Button shows no hover, neither during nor after the press. Given a mouse that leaves the pressed Button before it lets go, then nothing is pressed. Verify: browser tests with both kinds of pointer.
- [ ] AC3 Given a click with the mouse, then no focus line shows. Given Tab, then the line in `ring` is 2 wide, stands 2 outside the edge and has the radius of the part plus 4. Verify: a browser test.
- [ ] AC4 Given `loading` that turns on, then the Spinner grows from no width on the spring `swap` and the label moves with it. The Button keeps its focus. Verify: a browser test at 50 ms and at the end.
- [ ] AC5 Given a Switch with a `name` in a form, then the form sends `on` while the Switch is on and nothing while it is off. A reset brings back the state it started with. A Button of the type `submit` sends the form. Verify: a browser test.
- [ ] AC6 Given a label that is too long for its room, then it ends with an ellipsis, and a screen reader gets the whole text. Verify: a browser test in a narrow parent.
- [ ] AC7 Given a field scope with a label, a description, an error, `required` and `disabled`, then the Switch keeps its own label. It is announced with the rest and is disabled, and the error does not change its look. Verify: a browser test that sets the scope itself.
- [ ] AC8 The styles of Button and Switch use only `DESIGN.md` tokens and values from their contracts: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the two contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- A Button with `href` and `disabled` leads nowhere and is skipped by Tab.
- A Switch that is pressed twice within 50 ms ends where the last press says, and its thumb turns round on its way.
- Safari does not focus a Button on a click.
- A Button of an icon size without an `icon` is reported in development builds.

## Scope

Owns: Button, Switch and the shared parts of a control for the web.
Touches shared: `button.json` and `switch.json` (the line of the web), and the generated files.
Out of scope: the Tooltip of a cut text (71), Field itself (57), and any change to an approved value. When a case cannot pass unchanged, the ticket stops and says so, because the user then decides (Rollout, gate after step 1).

## Hints (may be stale)

- The Tooltip and the Field come in steps 3 and 4. The two shared parts exist now, so that those tickets change one file and not every control.

## Open questions

None.
