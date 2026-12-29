---
id: ui-kit-foundation/13
type: task
title: "Option types and stylesheets of Svelte components come from the contracts"
status: done
blocked_by: [04]
covers: [R16, R19]
areas: [generator/web-look]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 13: Option types and stylesheets of Svelte components come from the contracts

## Outcome

The options, the sizes, the colours and the movements of a Svelte component are written by the generator. A component that forgets an option does not pass the type check.

## Why

A value in a component's code that is not in its contract is an anti-goal of the kit. Spec: ui-kit-foundation R16, R19. `contracts/components.md` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `readContracts()` in `tools/contracts/read.ts` (from 04)
- `tools/contracts/names.ts` (from 04)
- `branches(value)` in `tools/contracts/value.ts` (from 04)
- `sections(platform, render)` in `tools/contracts/sections.ts` (from 04)
- `tools/contracts/test/every-form.json` (from 04)
- `design/components/button.json`, `design/components/switch.json` and `design/components/spinner.json` (from 04)
- A writer is one file in `tools/generate/writers/` that exports `write()` (from 01)

Produces (exact, because 23 tickets build on it):
- `look.ts` in the folder of a component holds the type of its options, such as `ButtonOptions`, the types of its choices, such as `ButtonVariant`, its defaults, its movements and its numbers.
- `look.css` in the folder of a component holds every value of its parts in the cascade layer `pickman`. A part has the class `pm-<component>-<part>`, such as `pm-button-control`. An option is an attribute such as `data-variant="outline"` or `data-pressed="true"`. A state is one such as `data-state-pressed`, and a choice one such as `data-choice-selected`, so an option and a state of one name never meet. All of them stand on the outermost element or on the part of an entry.
- `Rest<ButtonOptions>` is the type of the attributes that a component may pass on. It refuses an option of the contract.
- `web/gallery/src/every-option.svelte` uses every option of every built component once. Toast stands there as a call of `toast({ … })`.

## Acceptance criteria

- [ ] AC1 Given `tools/contracts/test/every-form.json`, when the writer runs, then its files hold every option type, every branch of every value, every movement and every number of that contract, and they compile without a warning. Verify: a test that writes the files into a temporary folder and runs the compiler of TypeScript on them.
- [ ] AC2 Given each contract in `design/components/`, with this platform turned on in a copy, when the writer runs, then its look file compiles by itself. Verify: a test over the folder. A later contract is covered without a change to it.
- [ ] AC3 Given a part whose value names the states hover, pressed and disabled, when several of them hold, then the value of the last one in the order of `components.md` counts. A state that the value does not name changes nothing. Verify: a test for each pair of states, on the part of the test contract that names all three.
- [ ] AC4 Given an option that is in a contract and missing in the code of its component, then `bun run check web` fails and names the option. Verify: a test with a small component that leaves out one option.
- [ ] AC5 Given `button.json`, then the options `href` and `type` exist on the web only, and every other name has the form of its language. Verify: a test of the written names.
- [ ] AC6 Given `disabled` that a component does not take as an option but passes on as an attribute, then the type check fails, although `disabled` is a valid attribute of HTML. Verify: a test that must not compile.
- [ ] AC7 Given an unlayered rule of the application for the class of a part, then it wins over the kit. Verify: a browser test with one element.
- [ ] AC8 Given an element whose option `pressed` is on or off, and which is held down or not, then the stylesheet of the test contract gives it four different fills. Verify: a browser test.

## Test seam

The writer as a function, and its files in the hands of the compiler and of a browser.

## Edge cases to pin

- Text sizes, line heights and the heights of controls are in `rem`, all other sizes in px.
- The radius of a ring is the radius of its part plus gap and width.
- A value along `device` takes `pointer` on the web, also in the browser of a phone.
- A value along `window` changes at 640: 639 is `compact`, and 640 is `wide`.
- A number or a movement with `only` is written for the platforms that it names, and for no other.

## Scope

Owns: the writer of the look and the options for Svelte, and the file that uses every option.
Touches shared: none.
Out of scope: components (16 on), and pages in the gallery (16).

## Hints (may be stale)

- `import.meta.glob` finds pages without a list. A component's stylesheet is plain CSS, because a Svelte package ships its sources uncompiled.

## Open questions

None.
