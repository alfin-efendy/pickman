---
id: ui-kit-foundation/27
type: story
title: "Button and Switch run unchanged on three platforms, and the check finds what a component misses"
status: done
blocked_by: [08, 22, 23, 24, 25, 26]
covers: [R17, SC4]
areas: [check/coverage]
size: S
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 27: Button and Switch run unchanged on three platforms, and the check finds what a component misses

## Outcome

The same two contract files pass on the web, in Flutter and in egui. From now on the check fails when a component misses its code, a passing case, its gallery page or its documentation page on a platform that its contract names. Demo path: take the page of Switch out of the web gallery, run `bun run check`, and read what is missing and where.

## Why

The chosen approach rests on contracts that run unchanged everywhere. The other 23 components are worth building only when that holds. Spec: ui-kit-foundation R17, SC4.

## Interfaces

Consumes (exists at this ticket's base):
- `build/cases/web/<component>.json` (from 16)
- `build/cases/flutter/<component>.json` (from 17)
- `build/cases/egui/<component>.json` (from 18)
- `docs/components/<component>.md` (from 22)
- `bun run compare [page]` (from 26)
- `Button` from `@pickman/svelte/button` (from 23)
- `PmButton` (from 24)
- `Button::new(label)` (from 25)
- `bun run check` refuses an import from an earlier layer to a later one, and a circle of components (from 08)
- A check is one file in `tools/check/checks/` that exports `part` and `run()` (from 02)
- `readContracts()` in `tools/contracts/read.ts` (from 04)

Produces (exact, because 53 tickets build on it):
- `bun run check` fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names. It names the component, the platform and what is missing.
- The three platforms pass every case of `button.json`, `switch.json` and `spinner.json`. A platform ticket of a later component turns on its line in `platforms` and has to make this check pass.

## Acceptance criteria

- [ ] AC1 Given `design/components/button.json` and `design/components/switch.json`, then they equal the approved files of the spec, byte for byte, with all three platforms on. Verify: a comparison of the two pairs of files.
- [ ] AC2 Given a run of `bun run check`, then the results of the three platforms list the same cases for each of the two components, and every one has passed. Verify: a test that compares the three result files.
- [ ] AC3 Given a component without its code, without a passing case, without its gallery page or without its documentation page on one platform, then the check fails and names the component, the platform and the missing thing. Verify: one test for each of the four, on a copy of the repository.
- [ ] AC4 Given a platform with the reason "Not built yet." whose code exists, then the check fails too. Given a platform with another reason and no code, then it passes. Verify: two tests on contracts of their own.
- [ ] AC5 Given the Android emulator, when the pages `button` and `switch` of the Flutter gallery open there, then each control answers a tap, and the log holds no error. Verify: a manual run, its steps and what was seen in the pull request.
- [ ] AC6 Given `bun run compare`, then the page with Button, Switch and Spinner is handed to the user, with a list of what differs between the platforms and why. Verify: the path of the page and the list in the pull request.

## Test seam

The check on copies of the repository with one gap each.

## Edge cases to pin

- A case with `only` counts for the platforms that it names. A platform without any case fails.
- A result file from an older run does not count. The check reads the ones of its own run.

## Scope

Owns: the check of coverage, and the proof of step 1.
Touches shared: the looks of Button, Switch and Spinner, where the comparison shows a mistake.
Out of scope: changing a case so that it passes. When one cannot run unchanged on a platform, this ticket stops with a report, and the user decides how to go on (Rollout, gate after step 1).

## Hints (may be stale)

- The emulator on the user's machine is `Pixel_10_Pro_XL`. One run at a time can use it.

## Open questions

None.
