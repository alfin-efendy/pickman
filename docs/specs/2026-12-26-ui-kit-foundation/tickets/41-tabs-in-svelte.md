---
id: ui-kit-foundation/41
type: story
title: "Tabs in Svelte"
status: ready-for-agent
blocked_by: [38]
covers: [R18, R19, R20]
areas: [web/tabs]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 41: Tabs in Svelte

## Outcome

A Svelte application switches between the parts of a page with Tabs, by pointer and with the arrow keys. The mark glides to the chosen tab, and the new panel comes up from 4 below. Demo path: run `bun run gallery web tabs`, press ArrowRight on the first tab, and watch the mark and the panel.

## Why

The settings screen is made of three tabs (S1 to S3). Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Tabs. `contracts/components.md` and `mockups/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/toggle.json`, `design/components/toggle-group.json` and `design/components/tabs.json` (from 31)
- `design/gallery/toggle.json`, `design/gallery/toggle-group.json` and `design/gallery/tabs.json` (from 31)
- `nextInGroup(entries, active, key, options)` (from 38)
- `Pill` in the folder `shared` (from 38)
- `ScrollRow` in the folder `shared` (from 38)
- `pressable(options)` in the folder `shared` (from 23)
- `cutText(text)` in the folder `shared` (from 23)
- `Button` from `@pickman/svelte/button` (from 23)
- `Icon` from `@pickman/svelte/theme` (from 10)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `moving(start, kind)` in the folder `theme` (from 10)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `tools/pictures/web.ts` (from 19)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 53 and 85 build on it):
- `Tabs` from `@pickman/svelte/tabs`, with the options of its contract.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/tabs.json`, when `bun run check web` runs, then it exits 0. Every case that names the web passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Svelte. Verify: the output of the command, and `bun run pictures web tabs` without a difference.
- [ ] AC2 Given a new choice, then the old panel is gone in the next frame. The new one enters with its opacity and from 4 below, in `d200` on `out`. Verify: a browser test at 0, 100 and 200 ms.
- [ ] AC3 Given the variant `line`, then the list has a line in `border` along its lower edge only, and the mark is 1 high in `primary.outline` on it. The mark glides on `pill`, as in the variant `pill`. Verify: a browser test.
- [ ] AC4 Given three tabs, then only the chosen panel is drawn and stands in the tree for screen readers. Verify: a browser test.
- [ ] AC5 Given a panel without anything to focus, when Tab leaves the list, then the panel takes the focus and shows the focus line. Given a panel with a Button, then the Button takes it. Verify: a browser test with both panels.
- [ ] AC6 Given more tabs than fit, when End is pressed, then the list scrolls and the last tab is in view. Its focus line is not cut off, also in the variant `line`. Verify: a browser test with a narrow parent.
- [ ] AC7 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC8 The styles of Tabs use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- No `value` is given: the first tab is chosen, and no event fires.
- The application sets another `value`: the mark glides, the panel changes, and no event fires.
- The chosen tab is disabled: it stays chosen, and Tab lands on the first tab that is not disabled.
- With `stretch` all tabs are equally wide, also with labels of different length.
- Rendered on a server, the page shows the chosen panel without JavaScript.

## Scope

Owns: Tabs in Svelte.
Touches shared: the web line of `platforms` in `design/components/tabs.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: tabs that stand (decision D40), and keeping the state of a panel that is not shown, which belongs to the application. `components.md` does not change here: what seems wrong in it goes to the user.

## Open questions

None.
