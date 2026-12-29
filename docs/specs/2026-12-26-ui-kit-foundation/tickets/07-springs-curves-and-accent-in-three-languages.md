---
id: ui-kit-foundation/07
type: task
title: "Springs, curves and the accent rule give the same numbers in three languages"
status: done
blocked_by: [02]
covers: [R10, R13]
areas: [behavior/spring, behavior/curve, behavior/accent]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 07: Springs, curves and the accent rule give the same numbers in three languages

## Outcome

A movement is at the same place at the same moment on all three platforms, and an accent gives the same family everywhere.

## Why

The theme and every component move and colour themselves with these functions. Spec: ui-kit-foundation R10, R13.

## Interfaces

Consumes (exists at this ticket's base):
- `accentFamily(fill, surfaces, mode)`, `contrast(a, b)` and `over(top, surface)` in `web/svelte/src/behavior/accent.ts` (from 01)
- The packages `@pickman/svelte`, `pickman`, `pickman-tokens`, `pickman-behavior` and `pickman-egui` and the three galleries (from 01)
- The entry files of the packages already name every module of this plan, each with an empty file behind it (from 01)
- A check is one file in `tools/check/checks/` that exports `part` and `run()` (from 02)
- The vectors `springs.json`, `curves.json` and `accent.json` in `design/vectors/`, which 01 copied there.

Produces (exact, because 22 tickets build on it):
- `springAt(spring, start, ms)`, in Rust `spring_at(spring, start, ms)`. `start` holds position, target and speed. The answer holds position, speed, and whether the spring has settled.
- `curveAt(points, share)`, in Rust `curve_at(points, share)` gives the value of a curve at a share of its duration.
- `transitionAt(transition, start, ms)`, in Rust `transition_at(transition, start, ms)` takes a spring, or a duration with its curve, and answers as a spring does.
- `accentFamily(fill, surfaces, mode)` in Dart and `accent_family(fill, surfaces, mode)` in Rust, beside the one in TypeScript.

## Acceptance criteria

- [ ] AC1 Given the cases of `springs.json`, then each position is met within 0.0001 and each `settledMs` within 1, in TypeScript, Dart and Rust. Verify: the test of the vectors on each platform.
- [ ] AC2 Given the cases of `curves.json`, then each value is met within 0.0001 in the three languages. Verify: the same test.
- [ ] AC3 Given the cases of `accent.json`, then Dart and Rust give each role, each channel at most 1 of 255 apart. Verify: the same test.
- [ ] AC4 Given a spring that gets a new target after 100 ms, then its position and its speed are the same just before and just after. Verify: a unit test on each platform.
- [ ] AC5 Given one step of 250 ms or 250 steps of 1 ms, then the positions differ by at most 0.0001. Verify: a unit test on each platform.

## Test seam

The functions themselves. They know nothing about frames or drawing.

## Edge cases to pin

- A spring can pass its target (`press`, `swap`), so a position above 1 is right.
- A spring with a damping above the critical one needs the second form of the solution (`glide`, `pill`, `sheet`, `panel`).
- After a very long time the position is exactly the target.
- A duration of 0 answers with the target.

## Scope

Owns: the units spring, curve and accent in the behaviour layer of each platform.
Touches shared: none.
Out of scope: asking for frames, reduced motion and the loop of a movement (10, 11 and 12).

## Hints (may be stale)

- Dart uses Flutter's `SpringSimulation` for springs. Flutter's `Cubic` is up to 0.0027 off, and egui's `exponential_out` about 0.012, so both platforms need a curve of their own.
- Scratch code: `calc/spring-check.ts` and `calc/motion.ts` in `D:\Documents\repo\project\pickman\.agent-work\ui-kit-foundation\`.

## Open questions

None.
