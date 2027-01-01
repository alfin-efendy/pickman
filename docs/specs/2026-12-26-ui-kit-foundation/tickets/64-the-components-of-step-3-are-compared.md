---
id: ui-kit-foundation/64
type: task
title: "The components of step 3 are compared, and Label gets its case with an Input"
status: done
blocked_by: [53, 57, 58, 59, 63]
covers: [R18, R26, SC1]
areas: [review/step-3]
size: S
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/5"
---

# 64: The components of step 3 are compared, and Label gets its case with an Input

## Outcome

The components of step 3 look alike on the three platforms, as far as each can, and the user has the page that shows them side by side.

## Why

Three builders worked beside each other, so somebody has to put their results next to each other. Spec: ui-kit-foundation R18, R26, SC1, Rollout (step 3).

## Interfaces

Consumes (exists at this ticket's base):
- `bun run compare [page]` (from 26)
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names (from 27)
- `design/components/checkbox.json`, `design/components/radio-group.json` and `design/components/label.json` (from 32)
- `Field` from `@pickman/svelte/field` (from 57)
- `PmField` (from 58)
- `Field::new(label)` (from 59)
- `Label` from `@pickman/svelte/label` (from 44)
- `PmLabel` (from 45)
- `Label::new(text)` (from 46)
- `Input` from `@pickman/svelte/input` (from 54)
- `PmInput` (from 55)
- `Input::new(&mut value)` (from 56)

Produces (exact, because 84 builds on it):
- The contracts of Input, Textarea, Input Group and Field have all three platforms on, or a reason that is not "Not built yet.".

## Acceptance criteria

- [ ] AC1 Given `bun run compare`, then the page holds every example of Input, Textarea, Input Group and Field for the three platforms, in light and in dark. A difference in size, place, colour or text is mended, or stands in `differences` of the contract with its reason. Verify: the path of the page and the list of differences in the pull request.
- [ ] AC2 Given the contracts of Input, Textarea, Input Group and Field, then no platform has the reason "Not built yet.". Verify: a search for that text in the contracts.
- [ ] AC3 Given the Android emulator, when each page of this step opens in the Flutter gallery, then every control answers a tap, and the log holds no error. Verify: a manual run, its steps and what was seen in the pull request.
- [ ] AC4 Given a look that was mended here, then the pictures of every page on that platform were made again. `bun run pictures web`, `bun run pictures flutter` and `bun run pictures egui` report no difference. Verify: the output of the three commands.
- [ ] AC5 Given a file of this step that names another project in its first lines, then `THIRD_PARTY_NOTICES.md` names that project, its licence and what was taken. Verify: review of the files of the step against the notices.
- [ ] AC6 Given a Label that names an Input, when the Label is pressed, then the caret stands in the Input. The case and its fixture are in `design/components/label.json`, and all three platforms pass it. Verify: `bun run check` with its three platforms.

## Test seam

The page of the comparison, and `bun run check` with all its parts.

## Edge cases to pin

- Letters and edges differ between the platforms, and springs are the same. The comparison is about sizes, places, colours and texts.

## Scope

Owns: the comparison of this step, and the case of Label with an Input.
Touches shared: the code and the pictures of a component of this step, where the comparison shows a mistake, and `THIRD_PARTY_NOTICES.md`.
Out of scope: a new option, a changed value in a contract, and a component of a later step.

## Hints (may be stale)

- The emulator `Pixel_10_Pro_XL` serves one run at a time.

## Open questions

None.
