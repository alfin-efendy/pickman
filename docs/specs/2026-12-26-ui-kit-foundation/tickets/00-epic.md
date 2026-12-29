---
id: ui-kit-foundation/00
type: epic
title: "pickman, foundation and wave 1: 26 components on Svelte, Flutter and egui"
status: in-progress
approved: "2026-12-26 by alfin-efendy"
approved_digest: "sha256:2dc0ee57d5c09f49f839ae7bdd897f64123ab9a6b0d4c3f7c7b3cdf3a470ae8b"
spec: docs/specs/2026-12-26-ui-kit-foundation/spec.md
spec_digest: "sha256:e2e639b9e79b9c0b7aeb298e224d3f32ea33bd347409e8c5a55e2d0d3cd8663f"
method: flow
tracker: local
tracker_container: ""
tracker_key: ""
tracker_url: ""
---

# 00: pickman, foundation and wave 1: 26 components on Svelte, Flutter and egui

## Outcome

An application in Svelte, Flutter or egui takes one package and gets the same 26 components, with one look, one set of names and one motion. A gallery and a sample settings screen show them on all three platforms, and version 0.1.0 exists as tags.

## Why

Ryuzi's web, desktop and mobile hosts need one kit to start from, and none exists that has one look on these three platforms. Spec: ui-kit-foundation Summary, Intent and success.

## Success criteria

- SC1: every component has its contract, code, passing cases, gallery page and documentation page on every platform (tickets 53, 64, 77 and 84).
- SC2: the settings screen runs on three platforms, and the user accepts it beside the mockups (ticket 94).
- SC3: the user goes through the whole screen without a mouse, with NVDA and with TalkBack (ticket 94).
- SC4: every case passes on every platform it names, from the same file (tickets 27 and 84).
- SC5: three applications outside the repository use the packages by path and by git tag, and pull in nothing else (tickets 30 and 95).

## Binding constraints

Versions and dependencies:

| Package | Pulls into an application | Needs |
|---|---|---|
| `@pickman/svelte` | nothing; `svelte` is a peer dependency, from 5.46.4, the oldest version that is really tested | browsers from January 2026, when anchor positioning works in all engines; a fallback for `closedby` |
| `pickman` (Dart) | only the Flutter SDK | Flutter 3.50 or newer; no import of `material` or `cupertino` |
| `pickman-tokens` | nothing | Rust 1.95 |
| `pickman-behavior` | `pickman-tokens` | Rust 1.95 |
| `pickman-egui` | the two above and `egui` 0.38 | Rust 1.95 |

Other fixed points:

- Bun 1.5.0 or newer runs all JavaScript and TypeScript. Build and test tools may be npm packages, because they do not reach the kit's users. A version younger than two days is not installed (`minimumReleaseAge`).
- The exact versions of Bun, Flutter, Rust, Playwright and its browsers that the checks use are written down once, for the user's machine and for GitHub. Svelte is tested with the oldest and the newest version that the package allows.
- The generator and the checker use no npm packages.
- Rust: edition 2024, `unsafe_code` forbidden, `unwrap` and `expect` denied outside tests, no crate features, egui from crates.io. Unit tests stand beside the code, and each crate has one integration binary, `tests/it/main.rs`.
- Colours are sRGB with 8 bits per channel.
- WCAG 2.2 level AA: text 4.5:1, controls and their state 3:1, press areas at least 24 by 24. The outline of text fields, Textarea and Select is a chosen exception (D16). What is disabled is exempt.
- Text and names in the repository are in English. Prose is in British English, names in code in American English.
- Text files have LF line ends, set by `.gitattributes`. The check for generated files compares bytes.
- The repository is private, and nothing is published to a registry in phase one. The packages are marked "All rights reserved", and publishing them is switched off.
- Building for Android on the user's machine needs the Android command-line tools and accepted licences. He installs them himself.
- iOS cannot be built on the user's Windows machine. It is tested on GitHub's macOS runners. The free allowance of $12 a month covers about 193 macOS minutes, and it pays for the Linux and Windows runs too. No paid minutes are used.
- The pictures of the web and Flutter are made on the user's machine, in its Linux distribution `my-ubuntu` (WSL). He allowed installing Bun, Flutter and Playwright's browsers there, and Playwright's Firefox and WebKit on Windows.
- Fonts: Inter and JetBrains Mono, both under the SIL Open Font License, with their licence files. They are cut to Latin, Latin Extended, Greek and Cyrillic, with general punctuation and currency signs, and keep their figures of equal width. An application can replace them.

The pairs of colours that the generator measures, in light and in dark (R8). Today's values pass all of them:

| Minimum | Colour | On |
|---|---|---|
| 4.5:1 | `foreground` | `background` and `card`, each plain, under `hover`, under `pressed` and under `selection` |
| 4.5:1 | `mutedForeground` | the same without `selection`, and without `card` under `pressed`, where no part uses it and it reaches only 4.44 |
| 4.5:1 | `on` of each family | its `fill`, `hover` and `pressed` |
| 4.5:1 | `text` of each family | `background` and `card`, each plain, under its `tint` and under its `tintHover` |
| 3:1 | `outline`, `ring` and the `outline` of each family | `background` and `card` |

`border` and `borderStrong` are not measured. They separate or decorate, and a Button is recognised by its text.

UI follows `DESIGN.md`; no colour, type, spacing or radius value outside its tokens.

## Plan

| Wave | Ticket | Type | Blocked by | Size | Risk | Gate |
|---|---|---|---|---|---|---|
| 1 | 01 Tokens reach CSS, Dart and Rust with one command | story | none | M | medium | review |
| 2 | 02 `bun run check` runs every part and names what is missing | story | 01 | M | medium | review |
| 3 | 03 The generator refuses unsound tokens and keeps `DESIGN.md` in step | story | 02 | M | low | review |
| 3 | 04 A contract that breaks its rules is refused | story | 02 | M | medium | review |
| 3 | 05 Inter and JetBrains Mono ship with the three packages | task | 02 | S | low | review |
| 3 | 06 Icons, words and the letter table reach all three platforms | task | 02 | M | low | review |
| 3 | 07 Springs, curves and the accent rule give the same numbers in three languages | task | 02 | M | medium | review |
| 3 | 08 An import that points the wrong way fails the check | task | 02 | S | low | review |
| 3 | 09 One command makes the pictures of a platform and compares them | story | 02 | M | medium | review |
| 4 | 10 A Svelte application sets mode, accent and motion while it runs | story | 03, 05, 06, 07 | M | medium | review |
| 4 | 11 A Flutter application sets mode, accent and motion while it runs | story | 03, 05, 06, 07 | M | medium | review |
| 4 | 12 An egui application sets mode, accent and motion while it runs | story | 03, 05, 06, 07 | M | medium | review |
| 4 | 13 Option types and stylesheets of Svelte components come from the contracts | task | 04 | M | medium | review |
| 4 | 14 Option types and look values of Flutter components come from the contracts | task | 04 | M | medium | review |
| 4 | 15 Option types and look values of egui components come from the contracts | task | 04 | M | medium | review |
| 5 | 16 The cases of a contract run in the browser, first for Spinner | story | 09, 10, 13 | M | medium | review |
| 5 | 17 The cases of a contract run in Flutter, first for Spinner | story | 11, 14 | M | medium | review |
| 5 | 18 The cases of a contract run in egui, first for Spinner | story | 12, 15 | M | medium | review |
| 5 | 29 One command turns the repository into a version with its tags | story | 10 | M | medium | review |
| 6 | 19 Every page of the web gallery is pictured, rests, grows and works without JavaScript | story | 09, 16 | M | medium | review |
| 6 | 20 Every page of the Flutter gallery is pictured, rests, grows and has large press areas | story | 09, 17 | M | medium | review |
| 6 | 21 Every page of the egui gallery is pictured, rests and grows | story | 09, 18 | M | medium | review |
| 6 | 22 Each component has a documentation page made from its contract | story | 04, 16, 17, 18 | M | low | review |
| 7 | 23 Button and Switch work in Svelte as their contracts say | story | 19, 22 | M | medium | review |
| 7 | 24 Button and Switch work in Flutter as their contracts say | story | 20, 22 | M | medium | review |
| 7 | 25 Button and Switch work in egui as their contracts say | story | 21, 22 | M | medium | review |
| 7 | 26 One page shows the three platforms side by side | story | 19, 20, 21 | S | low | review |
| 7 | 28 GitHub runs the check on pull requests and on `main` | task | 09, 19, 20, 21 | M | medium | review |
| 8 | 27 Button and Switch run unchanged on three platforms, and the check finds what a component misses | story | 08, 22, 23, 24, 25, 26 | S | medium | review |
| 8 | 30 Three applications outside the repository use the packages | story | 23, 24, 25, 29 | M | medium | apply |
| 9 | 31 The contracts of Toggle, Toggle Group and Tabs | task | 27 | M | medium | review |
| 9 | 32 The contracts of Checkbox, Radio Group and Label | task | 27 | M | medium | review |
| 9 | 33 The contracts of Badge, Card, Item, Separator and Typography | task | 27 | M | medium | review |
| 9 | 34 The contracts of Input, Textarea, Input Group and Field | task | 27 | M | medium | review |
| 9 | 36 The contracts of Dropdown Menu, Tooltip and Toast | task | 27 | M | medium | review |
| 9 | 37 The contracts of Select and Combobox | task | 27 | M | medium | review |
| 10 | 35 The contracts of Popover, Dialog and Alert Dialog | task | 27, 34 | M | medium | review |
| 10 | 38 Toggle and Toggle Group in Svelte | story | 31 | M | low | review |
| 10 | 39 Toggle and Toggle Group in Flutter | story | 31 | M | low | review |
| 10 | 40 Toggle and Toggle Group in egui | story | 31 | M | low | review |
| 10 | 47 Badge in Svelte | story | 33 | S | low | review |
| 10 | 48 Badge in Flutter | story | 33 | S | low | review |
| 10 | 49 Badge in egui | story | 33 | S | low | review |
| 10 | 50 Card, Item, Separator and Typography in Svelte | story | 33 | M | low | review |
| 10 | 51 Card, Item, Separator and Typography in Flutter | story | 33 | M | low | review |
| 10 | 52 Card, Item, Separator and Typography in egui | story | 33 | M | low | review |
| 10 | 54 Input and Textarea in Svelte | story | 34 | M | medium | review |
| 10 | 55 Input and Textarea in Flutter | story | 34 | M | medium | review |
| 10 | 56 Input and Textarea in egui | story | 34 | M | medium | review |
| 11 | 41 Tabs in Svelte | story | 38 | M | low | review |
| 11 | 42 Tabs in Flutter | story | 39 | M | low | review |
| 11 | 43 Tabs in egui | story | 40 | M | low | review |
| 11 | 44 Checkbox, Radio Group and Label in Svelte | story | 32, 38 | M | low | review |
| 11 | 45 Checkbox, Radio Group and Label in Flutter | story | 32, 39 | M | low | review |
| 11 | 46 Checkbox, Radio Group and Label in egui | story | 32, 40 | M | low | review |
| 11 | 60 Popover in Svelte | story | 35 | M | medium | review |
| 11 | 61 Popover in Flutter | story | 35 | M | medium | review |
| 11 | 62 Popover in egui | story | 35 | M | medium | review |
| 12 | 53 The components of step 2 are compared on three platforms | task | 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52 | S | low | review |
| 12 | 57 Input Group and Field in Svelte | story | 44, 47, 54 | M | medium | review |
| 12 | 58 Input Group and Field in Flutter | story | 45, 48, 55 | M | medium | review |
| 12 | 59 Input Group and Field in egui | story | 46, 49, 56 | M | medium | review |
| 12 | 63 Text in a Flutter field can be selected, cut, copied and pasted by touch | story | 55, 61 | M | medium | review |
| 12 | 65 Dropdown Menu in Svelte | story | 36, 38, 50, 60 | M | medium | review |
| 12 | 66 Dropdown Menu in Flutter | story | 36, 39, 51, 61 | M | medium | review |
| 12 | 67 Dropdown Menu in egui | story | 36, 40, 52, 62 | M | medium | review |
| 12 | 71 Tooltip in Svelte | story | 36, 41, 47, 50, 60 | M | low | review |
| 12 | 72 Tooltip in Flutter | story | 36, 61 | M | low | review |
| 12 | 73 Tooltip in egui | story | 36, 43, 49, 52, 62 | M | low | review |
| 12 | 74 Toast in Svelte | story | 36, 47, 60 | M | medium | review |
| 12 | 75 Toast in Flutter | story | 36, 48, 61 | M | medium | review |
| 12 | 76 Toast in egui | story | 36, 49, 62 | M | medium | review |
| 13 | 64 The components of step 3 are compared, and Label gets its case with an Input | task | 53, 57, 58, 59, 63 | S | low | review |
| 13 | 68 Dialog and Alert Dialog in Svelte | story | 35, 57, 60 | M | medium | review |
| 13 | 69 Dialog and Alert Dialog in Flutter | story | 35, 58, 61 | M | medium | review |
| 13 | 70 Dialog and Alert Dialog in egui | story | 35, 59, 62 | M | medium | review |
| 13 | 78 Select in Svelte | story | 37, 47, 54, 65, 71 | M | medium | review |
| 13 | 80 Select in egui | story | 37, 49, 56, 67, 73 | M | medium | review |
| 14 | 77 The panels are compared on three platforms and hold together | task | 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76 | S | low | review |
| 14 | 79 Select in Flutter | story | 37, 48, 55, 66, 69 | M | medium | review |
| 14 | 81 Combobox in Svelte | story | 78 | M | medium | review |
| 14 | 83 Combobox in egui | story | 80 | M | medium | review |
| 14 | 85 The settings screen with its tab General in Svelte | story | 41, 50, 57, 60, 68, 74, 78 | M | low | review |
| 14 | 87 The settings screen with its tab General in egui | story | 43, 52, 59, 62, 70, 76, 80 | M | low | review |
| 15 | 82 Combobox in Flutter | story | 79 | M | medium | review |
| 15 | 86 The settings screen with its tab General in Flutter | story | 42, 51, 58, 61, 69, 75, 79 | M | low | review |
| 15 | 88 The tab Model of the settings screen in Svelte | story | 71, 81, 85 | M | low | review |
| 15 | 90 The tab Model of the settings screen in egui | story | 73, 83, 87 | M | low | review |
| 15 | 91 The tab Permissions and its Dialog in Svelte | story | 85 | M | low | review |
| 15 | 93 The tab Permissions and its Dialog in egui | story | 87 | M | low | review |
| 16 | 84 All 26 components hold on the three platforms | task | 53, 64, 77, 81, 82, 83 | S | low | review |
| 16 | 89 The tab Model of the settings screen in Flutter | story | 72, 82, 86 | M | low | review |
| 16 | 92 The tab Permissions and its Dialog in Flutter | story | 86 | M | low | review |
| 17 | 94 The user accepts the settings screen and goes through it without a mouse | task | 84, 88, 89, 90, 91, 92, 93 | M | medium | apply |
| 18 | 95 Version 0.1.0 exists as tags, and three applications use it | task | 28, 30, 94 | S | medium | apply |

18 waves; at most 14 tickets to build at the same time.

## Coverage

| Spec item | Covered by |
|---|---|
| R1 | 01, 08 |
| R2 | 01, 05, 08, 30 |
| R3 | 02 |
| R4 | 29, 30, 95 |
| R5 | 01, 02 |
| R6 | 02, 28 |
| R7 | 01, 03 |
| R8 | 03, 04 |
| R9 | 10, 11, 12 |
| R10 | 01, 07, 10, 11, 12 |
| R11 | 10, 19 |
| R12 | 10, 11, 12, 19, 20, 21, 71, 73 |
| R13 | 07 |
| R14 | 10, 11, 12 |
| R15 | 19, 20, 21, 77 |
| R16 | 04, 13, 14, 15, 31, 32, 33, 34, 35, 36, 37 |
| R17 | 27, 84 |
| R18 | 16, 17, 18, 23, 24, 25, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84 |
| R19 | 13, 14, 15, 23, 24, 25, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 54, 55, 56, 57, 58, 59, 60, 61, 62, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 78, 79, 80, 81, 82, 83 |
| R20 | 16, 17, 18, 23, 24, 25, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 78, 79, 80, 81, 82, 83, 94 |
| R21 | 20, 24, 35, 37, 63, 69, 79, 82 |
| R22 | 06, 16, 17, 18, 63 |
| R23 | 19 |
| R24 | 22 |
| R25 | 10, 11, 12, 16, 17, 18 |
| R26 | 26, 53, 64, 77, 84 |
| R27 | 85, 86, 87, 88, 89, 90, 91, 92, 93, 94 |
| R28 | 09, 19, 20, 21, 28 |
| SC1 | 53, 64, 77, 84 |
| SC2 | 94 |
| SC3 | 94 |
| SC4 | 16, 17, 18, 27, 84 |
| SC5 | 30, 95 |
| S1 | 85, 86, 87 |
| S2 | 88, 89, 90 |
| S3 | 91, 92, 93 |
| S4 | 91, 92, 93 |
| S5 | 85, 86, 87 |
| S6 | 10, 11, 12 |

## Risks and gates

Gates:

- **After step 1** (27): the cases of Button and Switch run unchanged on all three platforms. If one cannot, the work stops and the user decides. No ticket of step 2 or later starts before 27 is merged.
- **Steps for the user** (`apply`): 30, where he pushes one trial tag. 94, where he judges the screen and walks through it. 95, where he merges and pushes the tags. No other ticket waits for 30, except 95.
- **After each step** (53, 64, 77 and 84): the user gets the page of `bun run compare` with everything built so far. The next step does not wait for his answer.

Alone in the main checkout: 94 and 95, because they need the user's phone, his screen reader and his `main`.

On the user's machine: 09 installs Bun, Flutter and three browsers in `my-ubuntu`, and two browsers on Windows. He allowed it (D71).

One at a time on this laptop, also when several tickets are built side by side:

- the Android emulator, which 27, the closing tickets and 94 use. The closing tickets wait for each other because of it.
- a build of the Flutter gallery for Android, because Gradle takes up to 8 GB of memory. `bun run gallery flutter` opens a Windows window and needs no such build.
- the Linux distribution. The command of 09 keeps the order by itself.

In waves 10 to 12 more tickets are ready than the eight that are built at once. The longest chain goes through 31, 39, 45, 58, 69, 79, 82 and 89, so these go first. The same components on the web and in egui come next.

A value in a contract that differs from `components.md` is mended by the first ticket that finds it, for all three platforms. The others take it from the epic's branch.

Where a mistake would cost most:

- 13, 14 and 15: every component reads what they write.
- 16, 17 and 18: a runner that lets a fault pass makes every later proof worthless, so each is tested with one fault of every kind.
- 55 and 63: Flutter has no text field outside Material and Cupertino.
- 62: egui has no exits, no return of the focus, and remembers the first size of a popup.

Agent's calls, for the user to judge:

- One ticket builds one or two related components on one platform. A smaller ticket would have no picture of its own, and a larger one would not fit one review.
- The contracts of a group land first, with "Not built yet.", so that three platforms can be built at the same time (31 to 37).
- The pictures and the sweeps come before Button and Switch, so that every component is under them from its first line.
- 02 puts every dependency of the plan into the lock files, so that no two tickets change them.
- Button lands what later controls share: the press, the cut text and what a Field gives. 71 and 73 then add the Tooltip of a cut text in one place.
- The runners and the fixtures stand in the galleries, not in the packages, so that no application gets them.
- The check fails when a tool has another version than `versions.json` says, because pictures depend on it.
- One closing ticket for each step compares the platforms, runs the pages in the Android emulator, and adds the cases that needed a later component.
- The sweep that opens and closes a panel 200 times covers every page whose contract has `open`. 77 does the same for Tooltip and Toast, which have none.
- The contracts get a few more cases than `components.md` lists. Each stands for a rule that is written there, such as Enter in a Radio Group.
- The generated lists name all 26 components from the start, so that tickets built side by side do not change the same lines.
- For the check of circles, each unit in `shared` counts as a component of its own. Else the Tooltip of a cut text would be a circle.
- 95 is not part of the pull request of this epic, because it needs the merged `main`.

## Out of scope

- The other 40 components. They follow in waves of their own:

| Wave | Components |
|---|---|
| 2 Conversation and agent | Message, Message Scroller, Bubble, Marker, Attachment, Questionnaire, Trace, Code Block, Collapsible, Scroll Area |
| 3 Navigation and layout | Sidebar, Sheet, Drawer, Command, Menubar, Context Menu, Navigation Menu, Breadcrumb, Pagination, Accordion, Alert, Avatar, Button Group, Hover Card, Empty, Kbd, Progress, Skeleton, Slider, Resizable, Carousel, Input OTP, Aspect Ratio, Direction, Native Select |
| 4 Data | Table, Data Table, Calendar, Date Picker, Chart |

- Native Select and Navigation Menu exist on the web only, Direction on the web and in Flutter. That makes 193 implementations for all 66 components.
- The terminal look of Ryuzi. It is designed with the refactoring of its terminal interface. Two things here prepare it: tokens and behaviour are crates without egui, and every component works by keyboard alone.
- A registry, a public site, a Figma library, a command line tool that copies source files.
- Right to left in egui, wide gamut colours, a second brand, themes that replace more than the accent.
- What D40 and D48 leave out of the components of wave 1.
