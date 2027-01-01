---
id: ui-kit-foundation/60
type: story
title: "Popover in Svelte"
status: done
blocked_by: [35]
covers: [R18, R19, R20]
areas: [web/popover, web/shared/panel, web/behavior/presence, web/behavior/placement, web/sweeps/leaks]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/5"
---

# 60: Popover in Svelte

## Outcome

A Svelte application opens a small panel beside a Button. The panel grows out of its trigger, finds its place in the window, leaves the way it came, and gives the focus back. Demo path: run `bun run gallery web popover`, open the example near the lower edge, and see the panel stand above its trigger. Close it with Escape.

## Why

Popover is the first panel. What it needs for its place, its stack and its leaving serves all the others. Spec: ui-kit-foundation R18, R19, R20, and in components.md the sections 1 and 2 and the one on Popover. `contracts/components.md`, `mockups/` and `research/` stand beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `design/components/popover.json`, `design/components/dialog.json` and `design/components/alert-dialog.json` (from 35)
- `design/gallery/popover.json`, `design/gallery/dialog.json` and `design/gallery/alert-dialog.json` (from 35)
- `Button` from `@pickman/svelte/button` (from 23)
- `pressable(options)` in the folder `shared` (from 23)
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` (from 07)
- `look.ts` in the folder of a component (from 13)
- `look.css` in the folder of a component (from 13)
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `moving(start, kind)` in the folder `theme` (from 10)
- `data-part` (from 16)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- `tools/pictures/web.ts` (from 19)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)

Produces (exact, because 8 tickets build on it):
- `Popover` from `@pickman/svelte/popover`, with the options of its contract.
- `Presence` in the behaviour layer of the web says whether a panel is entering, open, leaving or gone, with its progress. When it opens again while it leaves, it turns round from where it is.
- `placed(trigger, side, align)` in the folder `shared` puts a panel beside its trigger with CSS anchor positioning, as section 2 of `components.md` says.
- `Panel` in the folder `shared` is the base of a panel: its place in the stack, the press outside, Escape, the focus and its return, the entrance and the exit.
- `panelStack` in the folder `shared` knows the open panels from bottom to top, and whether a modal one is among them.
- The sweep for leaks in `bun run check web` opens and closes the panel of every page whose contract has the option `open` 200 times. A new page is covered without a change to it.

## Acceptance criteria

- [ ] AC1 Given `"web": true` in `design/components/popover.json`, when `bun run check web` runs, then it exits 0. Every case that names the web passes, the sweeps find no fault on the page, and it has accepted pictures and a documentation page with an example in Svelte. Verify: the output of the command, and `bun run pictures web popover` without a difference.
- [ ] AC2 Given a press on the trigger, then the panel enters with its opacity in `d120`, and with a scale from 0.94 and 6 of travel away from the trigger in `d200`, both on `out`. It grows from the corner nearest to the trigger. It leaves with opacity, scale 0.97 and 3 of travel in `d120`. Verify: a browser test at the start, in the middle and at the end.
- [ ] AC3 Given a trigger near an edge of the window, then the panel goes to the other side when it has more room, slides along the trigger, and keeps 8 to every edge. When it is still too high, it scrolls inside. A panel above its trigger moves upwards. Verify: browser tests for the four sides in three browsers.
- [ ] AC4 Given an open panel, when the page scrolls or the window changes, then the panel stays at its trigger. Verify: a browser test.
- [ ] AC5 Given a panel that is leaving, when it opens again, then its opacity and scale go on from where they are. While it leaves it takes no input and is not announced. Verify: a browser test.
- [ ] AC6 Given an open panel, when the user presses another Button, then the panel closes and that Button is pressed. A press on the trigger closes the panel and does not open it again. Verify: a browser test.
- [ ] AC7 Given the last control of the panel, when Tab is pressed, then the panel closes and the focus goes to what follows the trigger. Shift+Tab on the first control closes it and goes to the trigger. A panel without a control takes the focus itself. Verify: a browser test.
- [ ] AC8 Given 200 times of opening and closing, then the numbers of listeners, timers, frames and elements are the same as before. Verify: the sweep, and a trial page that leaves a listener behind and must fail.
- [ ] AC9 Given a page that a server rendered with an open panel, then the panel can be seen before JavaScript runs. In WebKit the focus returns to the trigger although a click does not focus it there. Verify: browser tests with JavaScript off, and in WebKit.
- [ ] AC10 Given the pictures of every example in light and in dark, then each was looked at beside `mockups/overlay-motion.png` and `mockups/components.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC11 The styles of Popover use only `DESIGN.md` tokens and values from its contract: no literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The cases of the contracts through the runner, and browser tests for what a case cannot say.

## Edge cases to pin

- `mode` or `primary` changes while the panel is open: it changes its colours and stays open.
- The trigger disappears while the panel is open: the panel closes, and the focus is left to the application.
- Reduced motion turns on in the middle of the entrance: the panel jumps to its place, and its opacity goes on.
- Two panels are open, one inside the other: one press outside and one Escape close only the topmost.
- A content hidden with `visibility: hidden` while it is being placed cannot take the focus.
- The sources may not use a feature that a browser of January 2026 lacks. `popover="hint"` is one of them.

## Scope

Owns: Popover in Svelte, and what all panels share.
Touches shared: the web line of `platforms` in `design/components/popover.json`, and the generated files. A value in a contract that differs from `components.md` is mended for all three platforms and named in the pull request.
Out of scope: a scrim and a focus that stays inside (68), and panels that a pointer opens by resting (71). `components.md` does not change here: what seems wrong in it goes to the user.

## Hints (may be stale)

- The last keywords of anchor positioning are from December 2026, and only Chromium can tell in CSS that a panel flipped (`research/svelte-native.md`).

## Open questions

None.
