---
id: ui-kit-foundation/09
type: story
title: "One command makes the pictures of a platform and compares them"
status: done
blocked_by: [02]
covers: [R28]
areas: [pictures]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 09: One command makes the pictures of a platform and compares them

## Outcome

One command pictures the gallery of a platform on the right system and names each picture that is new, differs or is left over. On the user's machine, the pictures of the web and of Flutter come from his Linux distribution `my-ubuntu`. Demo path: run `bun run pictures` for the trial platform of the tests, change one colour, run it again, and read the name of the picture that differs.

## Why

Nothing may change its look unnoticed, and pictures from two systems never match. Spec: ui-kit-foundation R28.

## Interfaces

Consumes (exists at this ticket's base):
- The commands `bun run pictures`, `bun run compare` and `bun run release` start one file each in `tools/commands/` (from 02)
- `versions.json` (from 02)
- A check is one file in `tools/check/checks/` that exports `part` and `run()` (from 02)

Produces (exact, because 5 tickets build on it):
- `bun run pictures <web|flutter|egui> [page]` makes new pictures, compares them pixel by pixel with the accepted ones, and names each that is new, differs or is left over. With `--accept` the new ones become the accepted ones. One run at a time uses `my-ubuntu`, and the next one waits for it.
- A platform takes part with one file, `tools/pictures/<platform>.ts`, that exports `make(pages, folder, scale)`. It writes `<page>/<example>.<mode>.png` below that folder, with the name of the example in lower case and with hyphens. `mode` is `light` or `dark`.
- The accepted pictures stand in `web/gallery/pictures/`, `flutter/gallery/pictures/` and `rust/gallery/pictures/`, in scale 1.
- `tools/pictures/setup-linux.sh` installs the versions of `versions.json` in a Linux distribution: Bun, Flutter, and Chromium, Firefox and WebKit for Playwright. A second run changes nothing.
- `bun run check` compares the pictures of the system it runs on and names the platforms that it left out.

## Acceptance criteria

- [ ] AC1 Given `my-ubuntu`, when the set-up script has run twice, then `bun --version` and `flutter --version` there give the versions of `versions.json`, Playwright starts its three browsers, and the second run reports no change. Verify: a manual run, its output in the pull request.
- [ ] AC2 Given Windows, then Playwright starts Chromium, Firefox and WebKit. Verify: a test that opens an empty page in each.
- [ ] AC3 Given a trial platform with two examples and accepted pictures, when one colour changes, then the command ends with exit code 1 and names that picture. The new, the accepted and the marked difference lie in `build/pictures/`. Verify: a test with the trial platform.
- [ ] AC4 Given `--accept`, then the new pictures replace the accepted ones, and a picture without an example is deleted. The next run ends with exit code 0. Verify: the same test.
- [ ] AC5 Given two checkouts on Windows that picture a trial platform of the Linux system at the same time, then the second one says that it waits for the first, and each gets the pictures of its own sources. Verify: a test that starts both with another colour.
- [ ] AC6 Given Windows, when `bun run check` runs, then it says that the pictures of the web and of Flutter were left out. Verify: the output of the command.

## Test seam

The command with a trial platform that draws two coloured rectangles. The real platforms follow in 19, 20 and 21.

## Edge cases to pin

- A path with spaces in the name of the checkout works.
- A distribution that is stopped is started by the command.
- A run that is broken off leaves the accepted pictures as they were.
- Without WSL, the command says what is missing and what it was needed for.

## Scope

Owns: the command, the comparison, and the set-up of the Linux distribution.
Touches shared: the user's machine. He allowed installing Bun, Flutter and Playwright's browsers in `my-ubuntu`, and Firefox and WebKit for Playwright on Windows (decision D71). Nothing else on it changes.
Out of scope: pictures of a real gallery (19, 20 and 21) and `bun run compare` (26).

## Hints (may be stale)

- Setting up `my-ubuntu` changes no checkout, so other tickets can be built beside this one. `flock` in the distribution can keep the order of the runs.
- `my-ubuntu` is Ubuntu 24.04 with 572 GB free. It has Bun 1.4.3, and the `bun` on its PATH is the one of Windows. The system libraries for the browsers are there.
- The `node_modules` on D: are made for Windows, so the distribution needs a copy of the sources in its own file system, one folder for each checkout.

## Open questions

None.
