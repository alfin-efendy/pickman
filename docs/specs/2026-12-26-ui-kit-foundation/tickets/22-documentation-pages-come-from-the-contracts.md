---
id: ui-kit-foundation/22
type: story
title: "Each component has a documentation page made from its contract"
status: done
blocked_by: [04, 16, 17, 18]
covers: [R24]
areas: [generator/docs]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/1"
---

# 22: Each component has a documentation page made from its contract

## Outcome

Every component has one page in `docs/components/` that says when to take it, how to call it in three languages, and what it does on each platform. The generator writes it from the contract and from the examples of the galleries. Demo path: open `docs/components/spinner.md`, change the wording in the contract of Spinner, run `bun run generate`, and read the changed page.

## Why

A person or an agent that uses the kit reads these pages, so they must never lag behind the contract. Spec: ui-kit-foundation R24.

## Interfaces

Consumes (exists at this ticket's base):
- `readContracts()` in `tools/contracts/read.ts` (from 04)
- `branches(value)` in `tools/contracts/value.ts` (from 04)
- `design/gallery/<component>.json` holds `{ examples: [{ name, with, fixture, do, window, textScale, moves, only }] }` (from 04)
- A writer is one file in `tools/generate/writers/` that exports `write()` (from 01)
- The first example of a page is written by hand in `web/gallery/src/components/<component>/example.svelte` (from 16)
- The first example of a page is written by hand in `flutter/gallery/lib/components/<component>/example.dart` (from 17)
- The first example of a page is written by hand in `rust/gallery/src/components/<component>/example.rs` (from 18)

Produces (exact, because 23, 24, 25 and 27 build on it):
- `docs/components/<component>.md` has the same sections in every page: use and alternatives, example, parts, options, states and keys, motion, differences between platforms, wording. The example has the three headings Svelte, Dart and Rust. The reason of a platform without code, such as "Not built yet.", stands below its heading and nowhere else.
- Each package holds the page of every component in its folder `docs`, also of one that it does not have yet. So a copy never differs from the page in `docs/components/`.

## Acceptance criteria

- [ ] AC1 Given the three contracts, when `bun run generate` runs, then `docs/components/` holds `button.md`, `spinner.md` and `switch.md` with the sections in the given order. A section without content says so in one line and is not left out. Verify: a test that reads the headings of the pages.
- [ ] AC2 Given the first example of Spinner in each gallery, then `spinner.md` shows the text between its two marks for all three languages. Verify: the same test.
- [ ] AC3 Given the contract of Button, then `button.md` has a table of options with type, default and platforms, and a table of keys. It names each size and colour of a part by its token. Verify: a test that looks for every option, key and token of the contract.
- [ ] AC4 Given three branches that each turn on another platform of one contract and add its example, when they are merged one after the other, then git reports no conflict, and every copy equals the page. Verify: a test with `git merge-file` on the page and on its copies.
- [ ] AC5 Given the packed Svelte package, then `docs/spinner.md` is in it. The Flutter and the egui package hold the same file. Verify: `bun pm pack --dry-run`, `cargo package --list` and a test on the folder of the Flutter package.

## Test seam

The writer as a function: contracts and examples go in, pages come out.

## Edge cases to pin

- A `|` in a text of a contract does not break a table.
- An example keeps its indentation, without the one of the file around it.

## Scope

Owns: the writer of the documentation pages.
Touches shared: none.
Out of scope: pages written by hand, a list of all pages, and a website (decision D32).

## Hints (may be stale)

- Prettier must not touch the generated pages, because the check compares bytes.

## Open questions

None.
