---
id: ui-kit-foundation/77
type: task
title: "The panels are compared on three platforms and hold together"
status: ready-for-agent
blocked_by: [64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76]
covers: [R15, R18, R26, SC1]
areas: [review/step-4]
size: S
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 77: The panels are compared on three platforms and hold together

## Outcome

The components of step 4 look alike on the three platforms, as far as each can, and the user has the page that shows them side by side.

## Why

Three builders worked beside each other, so somebody has to put their results next to each other. Spec: ui-kit-foundation R15, R18, R26, SC1, Rollout (step 4).

## Interfaces

Consumes (exists at this ticket's base):
- `bun run compare [page]` (from 26)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)
- `Modal` in the folder `shared` (from 68)
- `DropdownMenu` from `@pickman/svelte/dropdown-menu` (from 65)
- `Tooltip` from `@pickman/svelte/tooltip` (from 71)
- `Toaster` and `toast({ … })` from `@pickman/svelte/toast` (from 74)
- `InputGroup` from `@pickman/svelte/input-group` (from 57)
- The sweep for leaks in `bun run check web` opens and closes the panel of every page whose contract has the option `open` 200 times (from 60)
- `Modal` in the folder `shared` (from 69)
- `PmDropdownMenu` (from 66)
- `PmTooltip` (from 72)
- `PmToaster` and `PmToaster.of(context).toast(…)` (from 75)
- `PmInputGroup` (from 58)
- The sweep for leaks in `bun run check flutter` opens and closes the panel of every page whose contract has the option `open` 200 times (from 61)
- `modal(ctx, id, options, draw)` in the module `shared` (from 70)
- `DropdownMenu::new(label, items)` (from 67)
- `Tooltip::new(text)` (from 73)
- `Toaster::show(ctx)` and `Toaster::toast(ctx, …)` (from 76)
- `InputGroup::new()` (from 59)
- The sweep for leaks in `bun run check rust` opens and closes the panel of every page whose contract has the option `open` 200 times (from 62)

Produces (exact, because 84 builds on it):
- The contracts of Popover, Dropdown Menu, Dialog, Alert Dialog, Tooltip and Toast have all three platforms on, or a reason that is not "Not built yet.".

## Acceptance criteria

- [ ] AC1 Given `bun run compare`, then the page holds every example of Popover, Dropdown Menu, Dialog, Alert Dialog, Tooltip and Toast for the three platforms, in light and in dark. A difference in size, place, colour or text is mended, or stands in `differences` of the contract with its reason. Verify: the path of the page and the list of differences in the pull request.
- [ ] AC2 Given the contracts of Popover, Dropdown Menu, Dialog, Alert Dialog, Tooltip and Toast, then no platform has the reason "Not built yet.". Verify: a search for that text in the contracts.
- [ ] AC3 Given the Android emulator, when each page of this step opens in the Flutter gallery, then every control answers a tap, and the log holds no error. Verify: a manual run, its steps and what was seen in the pull request.
- [ ] AC4 Given a look that was mended here, then the pictures of every page on that platform were made again. `bun run pictures web`, `bun run pictures flutter` and `bun run pictures egui` report no difference. Verify: the output of the three commands.
- [ ] AC5 Given a file of this step that names another project in its first lines, then `THIRD_PARTY_NOTICES.md` names that project, its licence and what was taken. Verify: review of the files of the step against the notices.
- [ ] AC6 Given a Toast behind an open Dialog, then the Toast can be seen, does not answer a press, F6 does not reach it, and its time stands still. When the Dialog closes, the time goes on. Verify: one test with the same name on each platform.
- [ ] AC7 Given a Dialog with a Popover, in it the trigger of a Dropdown Menu and in the menu a row with a Tooltip, each opened from the one before, then each stands above the one it came from. Escape closes them one after the other, from the top. Verify: one test with the same name on each platform. In Flutter it ends with the menu.
- [ ] AC8 Given a row of a Dropdown Menu whose text is cut, on the web and in egui, then the pointer and the keyboard show the whole text as a Tooltip above the menu. Escape hides the Tooltip first and then closes the menu. Verify: one test with the same name on both platforms.
- [ ] AC9 Given a Tooltip around a Button in an Input Group, then it describes that Button. The description of the Input stays as it is. Verify: one test with the same name on each platform.
- [ ] AC10 Given 200 Tooltips and 200 toasts that came and went, then what the sweep for leaks counts is the same as before. Verify: one test with the same name on each platform.

## Test seam

The page of the comparison, and `bun run check` with all its parts.

## Edge cases to pin

- Letters and edges differ between the platforms, and springs are the same. The comparison is about sizes, places, colours and texts.

## Scope

Owns: the comparison of this step, and the tests of panels beside each other.
Touches shared: the code and the pictures of a component of this step, where the comparison shows a mistake, and `THIRD_PARTY_NOTICES.md`.
Out of scope: a new option, a changed value in a contract, and a component of a later step.

## Hints (may be stale)

- The emulator `Pixel_10_Pro_XL` serves one run at a time.

## Open questions

None.
