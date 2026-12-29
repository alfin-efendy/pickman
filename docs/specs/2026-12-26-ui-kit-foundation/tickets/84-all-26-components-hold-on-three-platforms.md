---
id: ui-kit-foundation/84
type: task
title: "All 26 components hold on the three platforms"
status: ready-for-agent
blocked_by: [53, 64, 77, 81, 82, 83]
covers: [R17, R18, R26, SC1, SC4]
areas: [review/step-5]
size: S
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 84: All 26 components hold on the three platforms

## Outcome

The components of step 5 look alike on the three platforms, as far as each can, and the user has the page that shows them side by side. With them, all 26 components of the wave are done.

## Why

Three builders worked beside each other, so somebody has to put their results next to each other. Spec: ui-kit-foundation R17, R18, R26, SC1, SC4, Rollout (step 5).

## Interfaces

Consumes (exists at this ticket's base):
- `bun run compare [page]` (from 26)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)
- The contracts of Toggle, Toggle Group, Tabs, Checkbox, Radio Group, Label, Badge, Card, Item, Separator and Typography have all three platforms on (from 53)
- The contracts of Input, Textarea, Input Group and Field have all three platforms on (from 64)
- The contracts of Popover, Dropdown Menu, Dialog, Alert Dialog, Tooltip and Toast have all three platforms on (from 77)
- `design/components/popover.json`, `design/components/dialog.json` and `design/components/alert-dialog.json` (from 35)
- `Select` from `@pickman/svelte/select` (from 78)
- `Combobox` from `@pickman/svelte/combobox` (from 81)
- `Dialog` from `@pickman/svelte/dialog` (from 68)
- `PmSelect` (from 79)
- `PmCombobox` (from 82)
- `PmDialog` (from 69)
- `Select::new(options, &mut value)` (from 80)
- `Combobox::new(options, &mut value)` (from 83)
- `Dialog::new(title)` (from 70)

Produces (exact, because 94 builds on it):
- The 26 contracts have all three platforms on, or a reason that is not "Not built yet.".

## Acceptance criteria

- [ ] AC1 Given `bun run compare`, then the page holds every example of Select and Combobox for the three platforms, in light and in dark. A difference in size, place, colour or text is mended, or stands in `differences` of the contract with its reason. Verify: the path of the page and the list of differences in the pull request.
- [ ] AC2 Given the 26 contracts, then none of them holds the reason "Not built yet.". Each component has its code, its cases, its gallery page and its documentation page on every platform that its contract names. Verify: `bun run check`, and a search for that text in `design/components/`.
- [ ] AC3 Given the Android emulator, when each page of this step opens in the Flutter gallery, then every control answers a tap, and the log holds no error. Verify: a manual run, its steps and what was seen in the pull request.
- [ ] AC4 Given a look that was mended here, then the pictures of every page on that platform were made again. `bun run pictures web`, `bun run pictures flutter` and `bun run pictures egui` report no difference. Verify: the output of the three commands.
- [ ] AC5 Given a file of this step that names another project in its first lines, then `THIRD_PARTY_NOTICES.md` names that project, its licence and what was taken. Verify: review of the files of the step against the notices.
- [ ] AC6 Given an open Select inside a Dialog, then Escape closes the Select and not the Dialog, and so does a press on the scrim. Both cases and their fixture stand in `design/components/dialog.json`, and the three platforms pass them. Verify: `bun run check` with its three platforms.

## Test seam

The page of the comparison, and `bun run check` with all its parts.

## Edge cases to pin

- Letters and edges differ between the platforms, and springs are the same. The comparison is about sizes, places, colours and texts.

## Scope

Owns: the comparison of this step, the two cases of Dialog with a Select inside, and the count over all contracts.
Touches shared: the code and the pictures of a component of this step, where the comparison shows a mistake, and `THIRD_PARTY_NOTICES.md`.
Out of scope: a new option, a changed value in a contract, and the settings screen.

## Hints (may be stale)

- The emulator `Pixel_10_Pro_XL` serves one run at a time.

## Open questions

None.
