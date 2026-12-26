---
id: ui-kit-foundation/94
type: task
title: "The user accepts the settings screen and goes through it without a mouse"
status: ready-for-agent
blocked_by: [84, 88, 89, 90, 91, 92, 93]
covers: [R20, R27, SC2, SC3]
areas: [review/settings]
size: M
risk: medium
human_gate: apply
runs: main-checkout
tracker_key: ""
tracker_url: ""
pr: ""
---

# 94: The user accepts the settings screen and goes through it without a mouse

## Outcome

The user has seen the settings screen on the web, on his Android phone and as an egui application, beside the mockups, and accepts it. He has gone through all of it without a mouse, with NVDA and with TalkBack.

## Why

No machine can say whether a screen looks right or whether its speech makes sense, so a person judges both once. Spec: ui-kit-foundation R20, R27, SC2, SC3.

## Interfaces

Consumes (exists at this ticket's base):
- The page `settings` of the gallery has the tabs `general`, `model` and `permissions`, each with three files of its own (from 85)
- The page `settings` of the gallery has the tabs `general`, `model` and `permissions`, each with three files of its own (from 86)
- The page `settings` of the gallery has the tabs `general`, `model` and `permissions`, each with three files of its own (from 87)
- Each state of a screen in the spec is one test and one example of the page `settings`, both named after screen and state, such as `S1 Too long` (from 85)
- `bun run gallery web [page]` (from 10)
- `bun run gallery flutter [page]` (from 11)
- `bun run gallery egui [page]` (from 12)
- `bun run compare [page]` (from 26)
- The 26 contracts have all three platforms on (from 84)

Produces (exact, because 95 builds on it):
- The settings screen is accepted on the three platforms. The pull request holds the user's answers and what became of each thing that he found.

## Acceptance criteria

- [ ] AC1 Given the merged work of all tickets, then `bun run check` exits 0, and `bun run pictures web`, `bun run pictures flutter` and `bun run pictures egui` report no difference for all pages. Verify: the output of the four commands.
- [ ] AC2 Given the user's laptop and phone, then he gets an address for the browser, an APK and an egui program. Each opens the settings screen. Verify: a run of each by the agent first, on Windows and in the Android emulator.
- [ ] AC3 Given the page of `bun run compare settings` and the mockups, then the user accepts the screen of each platform in light and in dark, or names what differs. What has no mockup, he judges on the built screen. Verify: his answer for each platform in the pull request.
- [ ] AC4 Given NVDA on Windows, then he goes through S1 to S5 without a mouse, once in the browser and once in egui. A list names each step, its keys, and what NVDA should say. Verify: the two lists with his marks in the pull request.
- [ ] AC5 Given TalkBack on his phone, then he goes through S1 to S5 with such a list. Verify: the list with his marks in the pull request.
- [ ] AC6 Given something that he found, then it is mended, with a test or a case where one can show it, and he has confirmed it. Verify: the list of what he found, each with its change.

## Test seam

No test: a person judges. What he finds gets a test where one can show it.

## Edge cases to pin

- Between two walks the gallery is started again, because it keeps its changes in memory.
- A Toast and an error speak by themselves. The lists say when the user should wait for one.

## Scope

Owns: the lists of steps, the APK for the phone, and what the walk finds.
Touches shared: any component and any part of the screen where the user finds a mistake. The answers and the lists go into the pull request once it is open. Until then they are kept in a file of the working folder, because only the user pushes the branch or allows it.
Out of scope: iOS, which only runs on GitHub (decision D6), and wishes for new behaviour. They go into the specs of the next waves.

## Hints (may be stale)

- Flutter's template signs a release build with the debug key. That is enough for the user's own phone.
- NVDA is free and may have to be installed by the user.

## Open questions

None.
