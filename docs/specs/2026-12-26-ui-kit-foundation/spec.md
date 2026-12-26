---
title: "pickman: one UI kit for Svelte, Flutter and egui, foundation and wave 1"
spec_id: ui-kit-foundation
status: in-progress
size: standard
created: 2026-12-26
approved: "2026-12-26 by alfin-efendy"
approved_digest: "sha256:e2e639b9e79b9c0b7aeb298e224d3f32ea33bd347409e8c5a55e2d0d3cd8663f"
language: id
published: []
tickets: docs/specs/2026-12-26-ui-kit-foundation/tickets/
tracker: local
tracker_epic: ""
---

# pickman: one UI kit for Svelte, Flutter and egui, foundation and wave 1

## Summary

pickman is a UI kit with one look, one set of names and one motion on three platforms: Svelte for the web, Flutter for phones and egui for desktop applications. Its components are those of shadcn/ui, its look and motion follow beUI, and it is written from scratch with almost no dependencies. Its first user is Ryuzi, whose web, desktop and mobile hosts do not exist yet.

Phase one covers all 66 components in four waves. This spec holds what all waves share and the first wave in detail: 26 components, a gallery and a sample settings screen, on all three platforms. Waves 2 to 4 get a short spec each.

The values live in one set of files. A generator turns them into CSS, Dart and Rust, and one contract per component is tested on all three platforms.

## Intent and success

In the user's words:

> brainstroming membuat UI kit yang berjalan native tanpa banyak depency dan porting di fase pertama untuk framework svelte untuk web, flutter mobile, dan egui desktop app. kita buat component-component seperti yang ada di https://ui.shadcn.com/ dengan style dan animation seperti https://beui.dev/

> semua nya kita bangun from scratch

> jadi TUI akan menggunakan style yang akan kita buat sekarang bukan kita yang mengikuti ryuzi

The first quote names the platforms, shadcn/ui as the source of the components and beUI as the source of style and animation. The second rules out building on somebody else's kit. The third says who leads: pickman sets the style, and Ryuzi's terminal interface will follow it later.

- **SC1** Each of the 26 components of wave 1 has a contract, code, passing cases, a gallery page and a documentation page on every platform that its contract names.
- **SC2** The sample settings screen (S1 to S5) runs on the web, on Android and as an egui application, in light and dark. The user has compared it with the mockups side by side and accepts it. What has no mockup, he judges on the built screen.
- **SC3** The user goes through the whole settings screen without a mouse: with NVDA on the web and in egui on Windows, and with TalkBack on an Android phone.
- **SC4** Every case in the contracts passes on every platform it names, from the same file.
- **SC5** Three small applications outside this repository use the packages, by path and by git tag. They pull in nothing beyond the dependencies listed under Constraints.

## Goals, non-goals, anti-goals

Goals:

- One place for every value, name and rule. A change there reaches all three platforms or fails the build.
- Components that feel native where they run: the platform's own focus, text input, scrolling and screen reader interfaces.
- A base that Ryuzi's hosts and its terminal interface can start from.

Non-goals:

- The same pixels everywhere. The kit promises the same values, names, behaviour and springs.
- A public release. The packages are laid out so that they can be published later.
- The terminal look itself. It is designed together with the refactoring of Ryuzi's terminal interface.

Anti-goals, even if someone asks for them later:

- A value in a component's code that is not in a token or in its contract.
- A dependency that reaches the applications using the kit, beyond the list under Constraints.
- A fork of egui. Every application would have to patch egui the same way.
- Looks that follow Ryuzi's present interface.

## Requirements

### Repository and packages

- **R1** The repository has the layout shown under "Modules and interfaces". On every platform the code has three layers: values, behaviour, components. Imports point only from a later layer to an earlier one, and a check fails when one does not. A component may use other components, but never in a circle.
- **R2** Everything that reaches a user of the kit is written in this repository, except the dependencies listed under Constraints. Code or values adapted from another project carry its notice in `THIRD_PARTY_NOTICES.md`.
- **R3** Every script and every check runs with Bun as the only JavaScript runtime.
  - Given a machine that has Flutter, Rust and the browsers of the check, and no Node on its PATH, when `bun install` and `bun run check` run, then both finish without an error.
- **R4** An application can take each package by path and by git tag. All packages carry the same version number.
- **R5** Generated files are committed. The check fails when a generated file differs from what the generator writes.
- **R6** `bun run check` is the one entrance for every check of the repository except iOS: formatting, types, layers, contracts, generated files, vectors, cases, pictures and the coverage of R17. It compares only the pictures of the system it runs on (R28) and says which it left out. When a tool is missing, such as Flutter, the check fails and names it.

### Tokens and theme

- **R7** All shared values come from `design/tokens/`: `base`, `light` and `dark`, in the DTCG 2025.10 format. The generator writes them as CSS variables, Dart constants and Rust constants.
- **R8** The generator refuses to write, and says why, in each of these cases:
  - light and dark do not hold the same names;
  - the name of a token is not on the word list, is only digits, or is a reserved word in Dart or Rust;
  - a pair of colours listed under Constraints is below its minimum;
  - a contract breaks its schema, or names an unknown token, axis, entry or part;
  - the name of an option or of a part, or a value of an option, is a reserved word in the language of a platform where it exists;
  - in a contract, a text stands below 4.5:1 on the part that its `on` names, or a part with an `on` that carries no text has neither a fill nor a line that reaches 3:1 there.
- **R9** An application sets three things while it runs, and every component shows the change at once, without fading from the old colours to the new:
  - `mode`: `system`, `light` or `dark`;
  - `primary`: one colour, or a pair for light and dark;
  - `motion`: `system` or `reduced`.
- **R10** The family of a colour is calculated by the rule in [accent-rule.md](contracts/accent-rule.md), with the same results in the generator, Svelte, Dart and Rust.
  - Given `primary` set to `#0285f7`, then a primary button is filled with exactly `#0285f7` and its text is black.
- **R11** On the web, the first paint already has the right theme. With `mode` set to `system` this needs no JavaScript.
- **R12** Text follows the size that the user has set: through `rem` on the web, the system's text scale in Flutter and the zoom factor in egui. Controls grow with it, and nothing is cut off at 200%. The one-line texts named in section 1 of [components.md](contracts/components.md) are the exception: they end with an ellipsis when the room is too small.

### Motion

- **R13** Springs are stored as stiffness, damping coefficient and mass, and computed exactly, not step by step. Positions in [springs.json](contracts/vectors/springs.json) and [curves.json](contracts/vectors/curves.json) are met on every platform within the tolerance given there.
- **R14** Reduced motion follows one rule: whatever changes position, size or scale jumps to its end; opacity and colour keep their motion.
- **R15** When nothing moves, nothing is drawn again. Given any gallery page at rest, then egui asks for no further frame, Flutter schedules none, and the web page runs no animation and no timer. Examples that move for ever, such as a Spinner, are marked as such and left out.

### Components

- **R16** Every component has one contract in `design/components/`, valid against [component.schema.json](contracts/component.schema.json). The generator makes the option types and the look values of each platform from it.
  - Given an option that is in the contract and missing in the code of one platform, then that platform does not compile.
- **R17** A check fails when a component misses its code, a passing case, a gallery page or a documentation page on a platform that its contract names. A platform that is left out needs a reason in the contract. Until a platform is built, the reason is "Not built yet.", and none of these is left at the end of a wave.
- **R18** The 26 components of wave 1 behave and look as [components.md](contracts/components.md), [button.json](contracts/components/button.json) and [switch.json](contracts/components/switch.json) say.
  - They are Button, Badge, Label, Field, Input, Input Group, Textarea, Checkbox, Radio Group, Switch, Toggle, Toggle Group, Select, Combobox, Dialog, Alert Dialog, Dropdown Menu, Popover, Tooltip, Toast, Card, Item, Separator, Tabs, Spinner, Typography.
- **R19** Components, options, parts, variants and sizes have the same names on all platforms, in each language's own form. Dart classes start with `Pm`, CSS variables with `--pm-`.
- **R20** Every component can be used by keyboard alone and shows where the focus is. It gives its role, name and state to the platform's screen reader interface.
- **R21** In Flutter, press areas are at least 48 by 48, and controls have the heights in `control.touch`. Dialog, Alert Dialog, Select and Combobox come up as a card from the bottom.
- **R22** The words that the kit itself shows or announces are in English and stand in one list. An application can replace the whole list.
- **R23** On the web, every component can be read without JavaScript and used once it has loaded.

### Documentation, gallery and proof

- **R24** One documentation page per component, in Markdown, is generated from its contract and its gallery examples. All pages have the same order: use and alternatives, an example in three languages, parts, options, states and keys, motion, differences between platforms, wording. The pages are part of the packages.
- **R25** Each platform has a gallery with the same pages and the same examples, taken from `design/gallery/`, and with switches for mode, accent and reduced motion.
- **R26** `bun run compare` writes one HTML page that shows each gallery example of all three platforms side by side, in light and dark. It makes these pictures itself on the machine it runs on, and accepts none of them.
- **R27** The sample settings screen exists on all three platforms with the content and behaviour of S1 to S5. It is made of the kit's components. The colour circles in S1 are the only thing it draws itself.
- **R28** Pictures of every gallery page, in light and dark, are compared with the last accepted ones, each platform only with itself. Those of the web and Flutter are made and compared on Linux, those of egui on Windows. One picture shows one example. Panels have examples that start open, and an example that moves for ever is pictured at its start.

## Current state

- The repository `alfin-efendy/pickman` is private and holds one empty commit on `main`.
- Unofficial ports of beUI exist for Flutter and Svelte, both under the MIT licence. The Flutter one builds on Material in 166 of its 324 files, the Svelte one needs Tailwind and loses beUI's press animation. No kit has one look on Svelte, Flutter and egui ([existing-ports.md](research/existing-ports.md)).
- beUI's look and motion are numbers: four curves and eight springs, plus about eleven springs of single components. So they can be shared as data ([beui-style.md](research/beui-style.md)).
- The 66 components of shadcn/ui rest on about 14 shared behaviours ([shadcn-inventory.md](research/shadcn-inventory.md)).
- What each platform brings and what has to be written:

| | Brings | Has to be written |
|---|---|---|
| Web, [svelte-native.md](research/svelte-native.md) | `<dialog>`, popovers, anchor positioning, `inert`, `light-dark()` | the spring solver, exits of panels, moving in groups, type-ahead, Select and Combobox |
| Flutter, [flutter-native.md](research/flutter-native.md) | springs, menus, tooltips, radio groups and text editing in its `widgets` layer, without Material | the text field's handles and toolbar, switch, checkbox, tabs, toast, spinner, all looks |
| egui, [egui-native.md](research/egui-native.md) | popup placement, a focus trap for modals, variable fonts, AccessKit | springs, exits, focus return, moving in groups, soft shadows |

- egui cannot blur, cannot clip children to round corners, and does not know the system's reduced motion setting.
- Ryuzi's new repository has an engine and a terminal program. Its other hosts are planned and have no design yet.

## Constraints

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

The exact values are in the contract files:

- [base.tokens.json](contracts/tokens/base.tokens.json), [light.tokens.json](contracts/tokens/light.tokens.json) and [dark.tokens.json](contracts/tokens/dark.tokens.json) are the token source. They become `design/tokens/` unchanged.
- [accent-rule.md](contracts/accent-rule.md), with the cases in [accent.json](contracts/vectors/accent.json).
- [springs.json](contracts/vectors/springs.json) and [curves.json](contracts/vectors/curves.json). The vectors become `design/vectors/` unchanged.
- [component.schema.json](contracts/component.schema.json), [button.json](contracts/components/button.json), [switch.json](contracts/components/switch.json) and [components.md](contracts/components.md).

## Approaches considered

1. **Contract first, all three platforms wave by wave (chosen).** Values and contracts are data. The code of a component is written by hand on each platform, and one runner per platform reads the same cases. It costs a generator and behaviour written three times. It shows the limits of egui with the first component, not the last. The nearest example is XDS, with Svelte, Flutter and GPUI ([parity-practice.md](research/parity-practice.md)).
2. Svelte first, then port. Rejected: the copies drift without anyone noticing. beUI's own native file has four of the web's eight springs. The limits of egui would show only after 66 components exist.
3. Logic once in Rust, through WebAssembly on the web and a foreign function interface in Flutter. Rejected: focus, text input and screen readers would still be written per platform, and every application would carry a compiled module. That goes against "native tanpa banyak depency".

Starting from the existing beUI ports was ruled out by the user: "semua nya kita bangun from scratch". They may be read.

## Design

### User interface

The design system file is [DESIGN.md](contracts/DESIGN.md), approved together with this spec and applied by the builder. It becomes `DESIGN.md` at the root of the repository. The generator writes the groups `colors`, `typography`, `rounded`, `spacing` and `springs` of its front matter from the tokens. `motion`, `components` and the text are kept by hand, and the check compares the values in those two groups with the tokens. Every token and component in it is new; there is no earlier file.

- The look as a picture: [design-system.png](mockups/design-system.png). The page drawn from the file: [design-md.html](mockups/design-md.html).
- The components, with most of their variants and states: [components.png](mockups/components.png).
- The motion of Select, Popover and Dialog in three moments each: [overlay-motion.png](mockups/overlay-motion.png). The exact numbers are in [components.md](contracts/components.md).
- The source of all pictures: [pickman.figcraft](mockups/pickman.figcraft).

On the panels the user said "terpisah": they open apart from their trigger, and the trigger never turns into the panel. On the three smaller choices he said "1a 2a 3a": a dark scrim of 40%, the hairline around text fields, and text of 14 on phones.

Where this file and [components.md](contracts/components.md) differ, that one wins for what happens inside a component, and this one for the screens, the tools and everything else.

Where a picture and a contract file differ, the contract file wins. Known differences:

- The pictures show exits of 150 and 180 ms; the tokens allow 160.
- Cards with fields show a gap of 20 below their title; it is 16.
- The accent button is drawn with 10 on the left; it is 12.
- The chosen colour circle is drawn without its check mark.
- [settings-states.png](mockups/settings-states.png) shows an earlier text for the refused key, and the Badge "Connecting…" without its Spinner. The texts in S2 count.

Not drawn. The text is enough to build these, and the user judges them on the built screen (SC2):

- panels in dark;
- in S1 the states Too long, Wrong colour and Deleted, in S2 No match, in S4 Edit, Empty and Twice;
- an open Combobox, Tabs in `line`, a mixed Checkbox, a submenu, a Toast with a description, and Toasts behind each other;
- the line around the colour circles, and the icons `search`, `eyeOff`, `info`, `warning`, `error` and `plus`.

The sample settings screen is made for the gallery. Its data is invented and lives in memory: a restart brings back what the pictures show. Everything it holds acts at once, without a "Save" button.

#### S1 Settings, tab General

Design: [settings-desktop.png](mockups/settings-desktop.png), first column, and [settings-phone.png](mockups/settings-phone.png), first and fourth. The accent panel is in [overlay-motion.png](mockups/overlay-motion.png) and [components.png](mockups/components.png). The open Select on a phone is in [panels-phone.png](mockups/panels-phone.png).

Regions, in reading order:

1. The title "Settings", in `title`, a heading of level 1.
2. Tabs in `pill`: General, Model, Permissions. The page starts on General.
3. Card "You": the field "Name" with an Input, and "Instructions for every session" with a Textarea.
4. Card "Appearance", with a Separator between its rows: Theme (Toggle Group), Accent colour (Popover), Text size (Select), Reduce motion (Switch).
5. Card "Notifications": two rows with a Switch, a Separator between them.
6. Card "Data": one row with a destructive Button in `sm`.

Components: Typography, Tabs, Card, Field, Input, Textarea, Item, Toggle Group, Popover, Button, Select, Switch, Separator, Toast. A row is an Item: `responsive` for Theme and Text size, `horizontal` for the others. New, and only in this sample: the colour circles of the accent panel.

- They are six buttons of 24, each with the name of its colour and the state pressed.
- The chosen one carries the icon `check`, 14, in black or white by the accent rule. Around it stands a `ring` line, 2 wide, with a gap of 2. Its focus line stands another 2 outside of that.
- Each has a line of 1 in the `outline` that the accent rule gives for its colour. Without it, Amber and Green are too pale in light.
- On the web and in egui the panel is 264 wide, and the circles are spread evenly over its width. In Flutter it is 320 wide, and the circles stand 24 apart, so that each has a press area of 48.

What the controls do:

- Theme sets `mode`, Reduce motion sets `motion` to `reduced` or back to `system`, and the accent sets `primary`. All three act on the whole gallery.
- Accent colour: the trigger is an outline Button in `sm` with a circle of 14 in the colour, its name and the icon `chevron`. It is announced as "Accent colour: Black and white", with the name of the chosen colour (`accessibleName`). A circle in the panel sets the colour at once and leaves the panel open. The choices are "Black and white" (the kit's own pair), "Sky" `#0285f7`, "Violet" `#7c4dff`, "Green" `#00be6a`, "Amber" `#f9a300` and "Red" `#ee343b`.
- "Your own" takes `#` and six hexadecimal digits, in capitals or not. A complete value acts at once, and the trigger then shows it as it was typed. An empty field is no error, and a press on a circle empties it.
- Text size: "Small" is 90%, "Default" 100%, "Large" 115%, "Extra large" 130%. "Follow the system" takes the system's own scale. On the web that is the browser's text size, and "Default" is 16 px to 1 rem. "Default" is chosen when the gallery starts. egui cannot read a system text size, so there it equals "Default". The size is not part of the theme: the sample itself sets the root's font size on the web, the text scaler in Flutter and the zoom factor in egui.
- "Delete all…" opens S5.
- Two names are only heard: "Settings" for the list of tabs, and "Accent colour" for the accent panel.

States:

| State | When | What the user sees and can do |
|---|---|---|
| Default | the screen opens | the content of the picture |
| Too long | as soon as the instructions have more than 2,000 characters | the error "Shorten this by 12 characters.", with the real number, and "1 character" for one. It is announced once, when it appears |
| Wrong colour | "Your own" loses the focus with something in it that is not a complete value | the error "Enter a colour like #0285f7."; the old accent stays |
| Deleted | S5 was confirmed | the row says "No sessions on this device.", its button is disabled, and a success toast says "1,284 sessions deleted" |

Widths: from 640 the content is one column of at most 720, centred, with 48 above and below and 32 at the sides, and 24 between the cards. The Select for the text size is 208 wide there. Below 640 and in Flutter the sides are 16, the top 16 below the safe area, the lower edge 32 and the gap between the cards 16. There the tabs and the Theme group take the whole width, and Theme and Text size stand below their texts. The on-screen keyboard counts as the lower edge of the window, and the page brings the field with the focus into view above it. The gallery colours the phone's system bars to match the mode.

Keyboard: Tab goes through the tab list, then the content of the chosen tab. Nothing takes the focus when the screen opens.

Motion: the pill of the tabs and of the Theme group, the panels, and the new tab's content. Nothing moves when the screen opens.

Copy, besides the titles above:

| Where | Description |
|---|---|
| Name | "Shown to the agent and in shared sessions." |
| Instructions for every session | "139 of 2,000 characters", counted while typing |
| Theme: "System", "Light", "Dark" | "System follows this device." |
| Accent colour | "Buttons, switches and selected items." |
| Your own (in the panel) | "Text on it turns black or white by itself."; the placeholder is `#0285f7` |
| Text size | "Applies to the whole app." |
| Reduce motion | "Panels appear in place. Colours still fade." |
| When the agent needs an answer | "With a sound, also while the app is hidden."; it is on |
| When a session ends | "Only if it ran longer than 5 minutes."; it is off |
| Delete all sessions | "1,284 sessions, 3.2 GB on this device."; the button says "Delete all…" |

The name is "Alfina Kusumawardhani-Østergaard". The instructions are "Answer in Indonesian. Say what you will change before you change it, and run the tests afterwards. Leave everything under legacy/ as it is."

Content rules:

- Counts have a comma for thousands. Characters are counted as Unicode code points, so that all platforms get the same number.
- Descriptions wrap and are never cut.

Open: none.

#### S2 Settings, tab Model

Design: [settings-desktop.png](mockups/settings-desktop.png), second column, [settings-phone.png](mockups/settings-phone.png), second and fifth, and [settings-states.png](mockups/settings-states.png), first two columns. The tooltip is in [panels-desktop.png](mockups/panels-desktop.png).

Regions, in reading order:

1. Title and tabs, as in S1.
2. Card "Connection" with a Badge at the end of its header. Fields "Provider" (Select) and "API key" (Input Group).
3. Card "Default model". Fields "Model" (Combobox), "Thinking" (Radio Group) and "Daily limit" (Input Group).

Components: those of S1, and Badge, Input Group, Radio Group, Combobox, Tooltip, Spinner. The Badge is `live`. The key is read-only and `mono`. Behind it stand a ghost Button in `iconSm` with a Tooltip and a secondary Button in `sm`. The limit has "$" in front and "per day" behind, and the kind `decimal`.

What the controls do:

- Provider has "Halden Cloud", "Norrby" and "On this device". A new choice puts the connection into the state Connecting for 1.5 s. Another choice during that time starts the 1.5 s again. Halden Cloud and On this device then connect. Norrby refuses the key.
- "Show key" shows the whole key, `hk-sample-key-for-the-gallery-7f2c`, and becomes "Hide key" with the icon `eyeOff`.
- "Replace" puts the connection into Connecting for 1.5 s and then into Connected, for every provider. The description then says "Added just now." The key itself stays the same.
- Model has eight options: "kestrel-3-large-2026-11-preview" (chosen), "kestrel-3-large", "kestrel-3-medium", "kestrel-3-small", "kestrel-2-large", "kestrel-2-small", "merlin-1-code" and "merlin-1-code-mini". They are the same for every provider. After Connecting, Model shows its earlier choice again, also when the key was refused.

States:

| State | When | What the user sees and can do |
|---|---|---|
| Connected | the screen opens, or a key was accepted | the Badge "Connected" in `success` |
| Connecting | a provider was chosen, or "Replace" pressed | the Badge "Connecting…" in `secondary` with `loading`; Model is empty, `loading`, with the placeholder "Loading models…"; the error of a refused key goes, and the earlier description stands until the connection is made; everything else works |
| Refused | Norrby has answered | the Badge "Not connected" in `destructive`; the key has the error "Norrby refused this key just now. Replace it to go on." |
| Wrong limit | the limit loses the focus and is not an amount | the error "Enter an amount of 0 or more." |
| No match | the text typed in Model fits no option | "No results" in the list |

Widths: as S1. Below 640 nothing changes its order.

Keyboard: as S1. After "Replace" the focus stays on the button.

Motion: the Badge changes its content on `swap`; an error enters and its control moves sideways once.

Copy:

| Where | Text |
|---|---|
| API key | "Added 3 weeks ago, last used 2 minutes ago." |
| Model | "Used when a session does not name one." |
| Thinking: "Quick" | "Answers at once. Good for small edits." |
| "Balanced" (chosen) | "Thinks before a larger change." |
| "Deep" | "Slow and thorough. Costs about four times as much." |
| Daily limit, `25.00` | "Sessions stop at this amount. Spent today: $3.18." |

Content rules:

- The masked key shows its first three and its last four characters: `hk-•••••••••7f2c`.
- An amount is one or more digits, and after a point or a comma one or two more. It has no signs for thousands, and spaces around it are dropped. An empty field is not an amount.
- An amount shows a point and two decimals once the field loses the focus.

Open: none.

#### S3 Settings, tab Permissions

Design: [settings-desktop.png](mockups/settings-desktop.png), third column, [settings-phone.png](mockups/settings-phone.png), third and sixth, and [settings-states.png](mockups/settings-states.png), third column. The menu and the toast are in [panels-desktop.png](mockups/panels-desktop.png) and [panels-phone.png](mockups/panels-phone.png).

Regions, in reading order:

1. Title and tabs, as in S1.
2. Card "Allowed without asking" with four Checkboxes.
3. Card "Allowed commands", with the description "These run without asking." and an outline Button "Add command" in `sm` at the end of its header.
4. The commands, one row each: the command in `code`, a Badge, and a ghost Button in `iconSm` with the icon `more` that opens a menu.

Components: those of S1, and Checkbox, Badge, Dropdown Menu, Tooltip, Toast.

A row of the list is 40 high, and its parts stand 12 apart. Between the rows are 4, and 16 below 640 and in Flutter. The menu and its trigger are called "Actions for git status", with the command of their row. The trigger has no Tooltip.

What the controls do:

- "Add command" opens S4 empty. "Edit" opens it with the values of the row. A new command goes to the end of the list, an edited one keeps its place.
- "Copy" puts the command into the clipboard and shows the success toast "Command copied". When the browser refuses it, an `error` toast says "Could not copy the command."
- "Remove" takes the row away and shows the success toast "Command removed" with the action "Undo". Undo puts it back in its old place among the rows that are there by then. When the same command stands on the list again with the same place, nothing is added.
- The menu holds "Edit" (`pencil`), "Copy" (`copy`), a separator, and "Remove" (`trash`, destructive). It is aligned to the end of its trigger.

States:

| State | When | What the user sees and can do |
|---|---|---|
| Default | the screen opens | five commands |
| Empty | the last command was removed | "None yet. The agent asks before every command." in `body`, muted |
| Long command | a command does not fit its row | from 640 it is cut with an ellipsis, and a Tooltip shows it whole on hover; below 640 it wraps. Without a mouse, the whole command is in the name of its menu Button and behind "Edit" |

Widths: from 640 the parts of a row stand side by side. Below 640 and in Flutter the Badge stands below the command, with 6 between them. The Button stays at the end.

Keyboard: after "Remove", the focus goes to the menu Button of the row that took its place, else to the one before, else to "Add command". After "Undo", it goes to the menu Button of the row that came back.

Motion: the menu, the toast and the check marks. Rows do not move when the list changes.

Copy:

| Where | Text |
|---|---|
| Read files (on) | "Only inside the project folder." |
| Edit files (on) | "Every edit can be undone from the session." |
| Run commands (off) | "Any command, also ones that delete files." |
| Open web pages (off) | "Includes searches." |

| Command | Badge |
|---|---|
| `git status` | "Everywhere" |
| `bun test` | "This project" |
| `cargo test --workspace --all-features -- --include-ignored --test-threads=1` | "This project" |
| `flutter build apk --release` | "This project" |
| `rm -rf target`, stored with the place "This project" | "Deletes files", in `warning` |

Content rules:

- A command that starts with `rm`, `del` or `rmdir` as a word, in capitals or not, has the Badge "Deletes files" instead of its place.
- A command is shown exactly as it was typed.

Open: none.

#### S4 Dialog "Add a command"

Design: [overlay-motion.png](mockups/overlay-motion.png), Dialog, [components.png](mockups/components.png), and [panels-phone.png](mockups/panels-phone.png), "On phones".

Regions, in reading order:

1. The title and the description "The agent runs it without asking."
2. The field "Command" with an Input. Its description is "Exactly as you would type it."
3. The Radio Group "Where": "This project" (chosen, "Only in D:\work\harbour-api.") and "Everywhere" ("In every project on this device.").
4. The actions: a ghost Button "Cancel", then a primary Button "Add command".

Components: Dialog, Field, Input, Radio Group, Button.

States:

| State | When | What the user sees and can do |
|---|---|---|
| Add | opened by "Add command" | title "Add a command", an empty field |
| Edit | opened by "Edit" | title "Edit command", the values of the row, and the action "Save command" |
| Empty | the action is pressed without a command | the error "Enter a command.", the focus in the field |
| Twice | the action is pressed with a command that another row already has with the same place | the error "This command is already on the list.", the focus in the field |

Widths: 416 wide and centred on the web and in egui, also in a phone's browser with 16 at the sides. In Flutter it is a card from the bottom.

Keyboard: the focus starts in the field, in Flutter on the card. Enter in the field presses the action. Escape and "Cancel" close the dialog and return the focus to what opened it. After "Edit" that is the menu Button of the row.

Motion: the entrance and the exit of a Dialog.

Copy: as above. Content rule: spaces before and after a command are dropped.

Open: none.

#### S5 Alert Dialog "Delete 1,284 sessions?"

Design: [panels-desktop.png](mockups/panels-desktop.png), "Alert Dialog", and [panels-phone.png](mockups/panels-phone.png).

Regions: the title "Delete 1,284 sessions?", the description "This frees 3.2 GB and cannot be undone. The files in your projects stay as they are.", and the actions "Keep them" and "Delete sessions".

Components: Alert Dialog with `destructive`.

States: one. The action closes it and puts S1 into its state Deleted.

Widths: as S4.

Keyboard: the focus starts on "Keep them". After "Keep them" or Escape it returns to "Delete all…". After "Delete sessions" that button is disabled, so the focus goes to the tab "General", and the page scrolls to it.

Motion: that of an Alert Dialog. Copy: as above. Open: none.

#### S6 Gallery

No mockup. It is a tool for the user and the builder, and its layout is left to the builder.

- A list of all pages, and one page per component with all its examples: every variant, size and state, a long text, and a disabled form.
- One page with all tokens and icons, one with all springs and curves in motion, and the settings screen.
- Three switches on every page: mode, accent with the six colours of S1, and reduced motion. The settings screen fills the window without them, because its own controls set the same three.
- The names of pages and examples are the same on all platforms. They stand in `design/gallery/`, one file per component, written together with its contract. The first example of a page is also the one on its documentation page.
- What no option can set, such as hover, pressed and focus, an example reaches with the steps of a case.
- Each page can be opened by name from the command line, so that the pictures for R26 and R28 need nobody to click.

Open: none.

### API contract

None. The kit has no network interface.

### Data model

None. The kit stores nothing. The sample keeps its data in memory.

### Modules and interfaces

```text
DESIGN.md                    the readable half of the design, its values from the tokens
THIRD_PARTY_NOTICES.md
package.json, bunfig.toml    Bun workspace, one entrance: bun run check
design/
  tokens/                    base, light, dark
  component.schema.json      the form of a contract
  components/                one contract per component
  gallery/                   the examples of each component
  vectors/                   springs, curves, accent
  icons/                     one SVG per icon
  fonts/                     Inter and JetBrains Mono, with their licences
  words.json                 the words of the kit
tools/                       generator, checker, compare; Bun, no npm packages
docs/components/             generated pages
web/svelte/                  @pickman/svelte
web/gallery/
flutter/pickman/             pickman
flutter/gallery/
rust/                        Cargo workspace with its own toolchain and lint files
  crates/tokens/             pickman-tokens
  crates/behavior/           pickman-behavior
  crates/egui/               pickman-egui
  gallery/
```

In Rust the three layers are three crates, because Ryuzi's terminal program will need the first two without egui. In the web and Flutter packages they are the folders `tokens`, `behavior` and one folder per component. Two more folders count as components: `theme`, for what the theme needs from the platform, and `shared`, for what several components draw alike, such as the focus line. In Rust both are part of `pickman-egui`. The data of the theme and the words of the kit belong to behaviour, icons and fonts to values. A component's folder has the same name everywhere and equals its contract file, for example `dropdown-menu`, or `dropdown_menu` where the language asks for it. In Svelte, each part of a component is a file of its own, and each component has an import path of its own. In code the accent is called `primary`, because `accent` means a hover fill in shadcn/ui.

**Tools**

| Command | Reads | Gives |
|---|---|---|
| `bun run generate` | `design/`, the gallery examples | the token files, look values and option types of each platform, one file per platform that uses every option of every component once, the lists of the components that a package exports and of the pages in a gallery, the icons, the letter table for comparing text, `docs/components/`, five groups in the front matter of `DESIGN.md` |
| `bun run check` | everything | exit code 0, or a list of what failed, each with the file and the reason. With `web`, `flutter`, `rust` or `design` behind it, it runs that part only and says so |
| `bun run gallery <web\|flutter\|egui> [page]` | the gallery | the gallery, open at that page, with the mode, the accent and reduced motion as further choices |
| `bun run pictures <web\|flutter\|egui> [page]` | the gallery | new pictures beside the accepted ones, made on the system of R28: on Windows, those of the web and Flutter come from WSL. With `--accept` they become the accepted ones |
| `bun run compare` | the galleries | one HTML page (R26) |
| `bun run release <version>` | the repository | the version in every package, the tag `v<version>`, and the tag `svelte-v<version>`, which holds only the built Svelte package |

`bun run release` starts only on a clean `main` with a green check and a free tag. Everything it does stays on the machine, and it takes everything back when a step fails. It prints the line that pushes, and the user runs it. Until 0.1.0 the packages carry the number 0.0.0.

Names change by one rule per platform. `color.primary.text` becomes `--pm-color-primary-text` in CSS, `primaryText` in Dart and `primary_text` in Rust. An application reads them from the theme, group by group: `PmTheme.of(context).colors.primaryText` and `Theme::of(ctx).colors.primary_text`, and in the same way `space`, `radius`, `text`, `shadow` and `motion`. Only theme tokens become CSS variables. The values of a component are written into its own stylesheet.

**Behaviour**, once per platform, without any drawing. In Rust this is the crate `pickman-behavior`.

| Unit | Takes | Gives | Tested by |
|---|---|---|---|
| spring | stiffness, damping, mass, start, target, starting speed, time | position and speed at that time, and whether it has settled | `springs.json` |
| curve | four numbers, share of the duration | value | `curves.json` |
| accent | one colour, page, card, light or dark | the eight roles | `accent.json` |
| group | entries, which are disabled, direction, loop, active entry, key | the new active entry | unit tests |
| type-ahead | labels, active entry, letters with their times | the new active entry | unit tests |
| filter | labels, typed text | the labels that match, in order | unit tests |
| placement | rectangles of trigger, panel and window, side, align | position, side and largest height | unit tests; on the web, CSS anchor positioning does it |
| presence | open or closed, time | entering, open, leaving or gone, with the progress | unit tests |
| hover | pointer and focus events with their times | shown or hidden | unit tests |
| toast queue | toasts, updates, pauses, time | the front toast, those behind it, those that leave | unit tests |

Flutter uses its own `SpringSimulation` for the first unit. The rules behind the others are in section 2 of [components.md](contracts/components.md).

**Theme**

- Svelte: `<Theme>` at the root, with `mode`, `primary`, `motion`, `words` and `fonts`. It writes its variables into the page's head, also when the page is rendered on a server. A switch between the modes changes `color-scheme` and needs no new values.
- Dart: `PmTheme` around the application, with the same five. `system` follows both settings of the platform, "reduce motion" and "disable animations".
- Rust: a `Theme` value with the same five, given to egui's context. `system` follows the system for light and dark. It cannot do so for motion, because egui does not know that setting: the application passes `reduced` itself.
- `fonts` names two families, `sans` and `mono`. They replace Inter and JetBrains Mono in every text style. The application loads its own fonts.

**Runner for cases**, one per platform. It loads the contracts, mounts the component with the options of a case, does the steps and compares. The web runner drives a browser with Playwright, the Flutter one uses `flutter_test`, the egui one `egui_kittest`. Section 8 of [components.md](contracts/components.md) maps the roles.

A case that needs more than its component names a fixture. The contract describes the fixture, and each platform builds it once. When a fixture needs a component of a later step, its cases are added in that step.

**The shape of a component** in each language is in section 9 of [components.md](contracts/components.md).

## Behaviour, edge cases and errors

The rules for all components are in sections 1 and 2 of [components.md](contracts/components.md). Where a text says that development builds report something, they write one line to the console that starts with "pickman:", once for each place, and go on.

Beyond those rules:

- **An accent close to the page**, such as navy on dark: the line in `primary.outline` keeps the control visible. Its hover hardly shows, and this is accepted.
- **An accent with transparency, or not a colour**: refused. Development builds report it, and the last valid accent stays.
- **`mode` changes while a panel is open**: the panel changes its colours and stays open.
- **Reduced motion turns on in the middle of a movement**: the movement jumps to its end.
- **A spring gets a new target before it has settled**: it goes on from its position and speed, without a jump.
- **A frame takes very long**, for example 250 ms: the spring is where it would have been. No value explodes.
- **An overlay's trigger disappears while it is open**: the panel closes, and the focus is left to the application.
- **An empty Select**: it opens and shows "No results".
- **A `value` that is not among the options**: the control shows its placeholder and announces no value. Development builds report it.
- **Two entries with the same `value`**: development builds report it, and the first one counts.
- **Text twice as large**: heights grow, rows wrap, and a panel that no longer fits scrolls.
- **A wide gamut screen**: colours stay sRGB.

Traps that the web implementation has to pass, each with a test where a browser can show it:

- Safari does not focus a button on a click and skips buttons on Tab. A panel still returns the focus to its trigger.
- Firefox and Safari press a control twice when it sits inside its own `<label>`.
- Content that is hidden with `visibility: hidden` while it is being placed cannot take the focus.
- A panel rendered on the server as open must be visible before JavaScript runs.
- A leaving modal panel still catches the press on its scrim.
- The scroll lock counts its users and restores only what it changed. It never sets `position: fixed` on the body.

Traps on the other platforms:

- egui remembers the size of a popup's first opening and never lets it grow (egui issue 5225). The kit computes the height and passes it in.
- egui's test harness steps by 0.25 s. The springs must hold at that step.
- Flutter's scale and its two settings for reduced motion are read where a component draws, so that a change shows at once.

## Testing decisions

The main seam is the case runner: options and steps go in, option values, events, focus and the screen reader tree come out. It is the highest point that all three platforms share, and the same files feed it everywhere.

| # | What is proven | How |
|---|---|---|
| 1 | Tokens, names, contrast and contracts are sound, generated files are fresh | tests of the generator and `bun run check` |
| 2 | Springs, curves and the accent rule agree | the vectors, in TypeScript, Dart and Rust |
| 3 | Behaviour, keys, focus and roles | the cases, on each platform |
| 4 | The other behaviour units | unit tests beside the code |
| 5 | Nothing changes its look unnoticed | pictures of the gallery pages, each platform against itself, on the systems of R28 |
| 6 | Nothing is left behind | open and close every panel 200 times, then count listeners, timers, frames and elements; and R15 |
| 7 | The three look alike | `bun run compare` beside the mockup, looked at by a person for every component |
| 8 | Keyboard and screen reader in earnest | SC3, by hand, once at the end of wave 1, by the user |
| 9 | The sample does what S1 to S5 say | one test for each row of their States tables and each rule under Keyboard, with the same names on every platform |
| 10 | The web without JavaScript (R11, R23) | each gallery page, rendered on a server and opened with JavaScript off, in light and dark |
| 11 | Text at 200% (R12) | each gallery page at twice the text size: no text is cut except the one-line texts, and nothing overflows |

A good test here asserts what a user or a screen reader gets, and relations such as "inside" or "wider than". It does not repeat a number that somebody chose, because the generator already carries those.

Not tested automatically:

- That three toolkits look the same. Nobody has such a check, so the eye decides.
- How iOS looks on a real iPhone.
- Speech output. Only the tree behind it is checked.

## Rollout

Wave 1 is built in five steps. Each rests on behaviour that the step before has proven.

| Step | What it adds | Components |
|---|---|---|
| 1 | layout, generator, checker, tokens, springs, theme, fonts, words, icons, gallery shell, the case runner on three platforms, pictures, documentation pages, `compare`, continuous integration | Button, Switch, Spinner |
| 2 | states that stay, moving in groups, the gliding pill | Toggle, Toggle Group, Checkbox, Radio Group, Tabs, Badge, Card, Item, Separator, Label, Typography |
| 3 | text input, with handles and a toolbar in Flutter | Input, Textarea, Input Group, Field |
| 4 | panels: being there and leaving, placement, focus trap, toast queue, type-ahead; tooltips for texts that are cut, in the earlier components too | Dialog, Alert Dialog, Popover, Dropdown Menu, Tooltip, Toast |
| 5 | lists that unroll, with a filter, and the settings screen | Select, Combobox |

**Gate after step 1.** The cases of Button and Switch must run unchanged on all three platforms. If one cannot, the work stops and the user decides, because the chosen approach rests on this.

Continuous integration:

- on every pull request and on `main`, on Linux: generator, checks, Svelte, Flutter and Rust, with the pictures of the web and Flutter;
- on `main`, on Windows: the pictures of egui;
- before a release or by hand, on macOS: the Flutter tests on iOS.

A newer run cancels the older one of the same branch. When a picture is new or differs, the run fails and offers it as a download.

Committing a picture accepts it. Whoever builds a component looks at its pictures and commits them. At the end of each step, the user gets the page of `bun run compare` with everything built so far.

Wave 1 ends with version 0.1.0, as tags in the repository. The three applications of SC5 are tried against the local tags first. Then the user pushes the tags. Until then Ryuzi can take the packages by path from the folder beside its own. There is nothing to migrate and nothing to switch off. To step back, an application stays on the tag it has.

An egui release that breaks its interface brings a new pickman release. In 2026 there were five of them. This is a running cost of the egui package.

## Decision log

"Agent's call, shown" means that the user was told during the design and did not object. "Agent's call, new" was filled in while writing this spec, and the user has not seen it before.

D71 to D113 came from cutting the spec into tickets. "User, from a list" means that the agent proposed it in a list of 23 and the user agreed to all of them.

| # | Decision | Options | Recommended | Decided by |
|---|---|---|---|---|
| D1 | Bun is the only JavaScript runtime | Bun, Bun with Node | Bun | user: "pakai full bun saja tidak perlu pakai nodejs bisa?" |
| D2 | Everything from scratch, without the beUI ports, Tailwind, bits-ui, Material or Style Dictionary | from scratch, build on the ports | | user: "semua nya kita bangun from scratch"; the list is the agent's reading, shown |
| D3 | For the user's own projects first, without a registry | own projects, public from the start | own projects | user |
| D4 | beUI colours below the WCAG minimum are raised until they pass | raise, keep beUI's | raise | user |
| D5 | Flutter is adapted to touch: larger press areas, dialogs from the bottom | adapted, same shapes as the web | adapted | user |
| D6 | Android first, iOS through CI | Android first, Android only, both in full | Android first | user |
| D7 | pickman leads the style, and Ryuzi's terminal interface follows it later | pickman leads, follow Ryuzi | | user: "jadi TUI akan menggunakan style yang akan kita buat sekarang bukan kita yang mengikuti ryuzi" |
| D8 | All 66 components of shadcn/ui in phase one | 20 core ones, core and agent parts, all 66 | 20 core ones | user |
| D9 | Proof by a sample settings screen and a gallery | both, gallery only | both | user |
| D10 | Light, dark and one accent that can change while the application runs; black and white by default | one accent, none, every colour | one accent | user |
| D11 | Contract first, all three platforms wave by wave | see "Approaches considered" | contract first | user |
| D12 | Four waves of 26, 10, 25 and 5 components, with a short spec each for waves 2 to 4 | | four waves | user: "ya cocok" |
| D13 | Panels open apart from their trigger, on the web and on the desktop | apart, attached | apart | user: "terpisah" |
| D14 | Everything in the project is in English | | | user: "di project ini buat dalam bahasa ingris di chat saja dengan bahasa indonesia" |
| D15 | Black at 40% behind a dialog, in both themes, without a blur | dark, light blur | dark | user |
| D16 | The outline of text fields, Textarea and Select is the hairline `border`. It does not reach the 3:1 of WCAG 1.4.11. The user was told that an empty field nearly disappears, most in dark | hairline, 3:1 | 3:1 | user |
| D17 | Text is 14 on phones too, and one text scale serves all platforms | 14, 16 | 16 | user |
| D18 | One folder per platform, and three layers in each. The Rust part follows the practice of codex, grok-build and photocraft, the web part that of ui-sdk and shadcn-ui; the user named all five as examples | per platform, all packages in one folder | per platform | agent's call, shown |
| D19 | Generated files are committed | committed, built on use | committed | agent's call, shown |
| D20 | Packages are taken by path or git tag. Svelte gets a tag of its own, because Bun cannot read a subfolder of a git repository | git, private registry, tarballs | git | agent's call, shown |
| D21 | One version number for all packages | one, one per package | one | agent's call, shown |
| D22 | Flutter 3.50 is the oldest version | 3.35, 3.41, 3.50 | 3.50 | agent's call, shown |
| D23 | Two token levels: theme tokens and contracts. Raw values get no name | two, three | two | agent's call, shown |
| D24 | DTCG files as the source, and a generator of our own | own, Style Dictionary, Terrazzo, `DESIGN.md` as the source | own | agent's call, shown |
| D25 | The accent's fill is exactly the application's colour. Only its text and line versions move in lightness | exact, adjusted | exact | agent's call, shown |
| D26 | "Selected" is the primary fill, "disabled" is 50% opacity, everywhere | | | agent's call, shown |
| D27 | The focus line is grey, never in the accent | grey, accent | grey | agent's call, shown |
| D28 | Springs for what travels, durations for what appears | springs for all, split | split: beUI's small entrances are quicker than any spring token | agent's call, shown |
| D29 | Four durations: 120, 160, 200, 300 ms | four, beUI's many | four | agent's call, shown |
| D30 | Blur only on the web, and only while a content is exchanged | web only, everywhere, nowhere | web only | agent's call, shown |
| D31 | `Pm` before Dart classes, because 15 names exist in Flutter already | `Pm`, import prefixes | `Pm` | agent's call, shown |
| D32 | No Figma library and no documentation website in phase one | | | agent's call, shown |
| D33 | Built-in words are English and replaceable | English, translated | English | agent's call, shown |
| D34 | The destructive Button is red text on a red tint of 10% | tint, solid | tint | agent's call, shown |
| D35 | Outline Button and the accent button use `borderStrong` | `border`, `borderStrong` | `borderStrong` | agent's call, shown |
| D36 | Toasts stand at the lower right, on phones above the lower edge. A tooltip has no arrow. An Alert Dialog has no close button | | | agent's call, shown |
| D37 | On phones, Select and Combobox are cards from the bottom. Dropdown Menu and Popover stay at their trigger | | | agent's call, shown |
| D38 | Menus and Select open without motion from the keyboard | with, without | without | agent's call, shown |
| D39 | Text typed on touch screens in a browser is 16, because Safari on iOS zooms smaller text | 14, 16 | 16 | agent's call, shown |
| D40 | Left out of wave 1: Button `xs`, vertical Tabs and Toggle Group, Combobox with several choices, `sm` for Card, Select and Switch | | | agent's call, shown |
| D41 | Web and Flutter use start and end; the Direction component comes in wave 3 without egui, which has no bidirectional text | | | agent's call, shown |
| D42 | Browsers from January 2026 | from then, older ones with a fallback | from then | agent's call, shown |
| D43 | A combobox opens like a Select, not on beUI's morphing spring. The spring `morph` is dropped | like Select, beUI's own | like Select: one motion for one kind of panel, after D13 | agent's call, new |
| D44 | Exits take the nearest of the four durations. The pictures had 150 and 180 ms, the kit has 160 | nearest, a token of their own | nearest | agent's call, new |
| D45 | Heights in Flutter are 40, 48 and 56 | 40, 48, 56; the web's | 40, 48, 56 | agent's call, new |
| D46 | `motion` can be set in the theme, besides `mode` and `primary` | with, without | with: the sample's "Reduce motion" needs it | agent's call, new |
| D47 | In an open Select the focus moves to the rows | real focus, active descendant | real focus: VoiceOver on iOS does not read the other | agent's call, new |
| D48 | Also left out of wave 1: rows above and below an Input Group, Cards and Items that can be pressed, a magnifier in Flutter's text field, a clear button in Combobox, a toast stack that fans out | | | agent's call, new |
| D49 | A chosen option in a Combobox can be replaced, not removed, and free text is not accepted | | | agent's call, new |
| D50 | Text fields and Select show `borderStrong` under the pointer | with, without | with, as beUI has it on Select | agent's call, new |
| D51 | An error with the focus has a red line of 2, so that the focus shows | red, grey | red | agent's call, new |
| D52 | Only the front toast can be read and pressed, and only its time runs. All stop while a dialog is open | | | agent's call, new |
| D53 | A Badge announces changes only with `live` | always, on request | on request: categories would be noise | agent's call, new |
| D54 | Text is compared without case and accents, with a table written by the generator | with, without accents | without | agent's call, new |
| D55 | Dart and Rust offer no way to override a look in wave 1. The web accepts `class` and `style` | | | agent's call, new |
| D56 | "Model" in the sample is a Combobox and "Provider" a Select | | | agent's call, new |
| D57 | What the sample's controls do, its extra texts and its invented providers, as written in S1 to S5 | | | agent's call, new |
| D58 | The colour circles are the only thing the sample draws itself | own drawing, a new component | own drawing | agent's call, new |
| D59 | A gap of 16 in every Card and 20 between the fields of a form | | | agent's call, new |
| D60 | Fonts ship with the kit, cut to Latin, Latin Extended, Greek and Cyrillic | all scripts, cut | cut: egui embeds them, and Inter alone is 877 kB | agent's call, new |
| D61 | The repository stays private | private, public | private | agent's call, shown |
| D62 | Every map of values in a contract says along which axis it runs | written, guessed from its keys | written: `error` is a state and also a kind of Toast | agent's call, new |
| D63 | Options avoid words that a language reserves: Input has `kind` and not `type`, Label `control` and not `for`, Toast and Typography `variant` and not `type` or `style`; the plain variant is `neutral` and not `default` | the usual words, other words | other words: `type` and `for` are reserved in Rust, `default` in Dart, and `style` is an attribute in HTML | agent's call, new |
| D64 | A Button can have an `accessibleName` besides its label | with, without | with: the accent button shows only the name of a colour | agent's call, new |
| D65 | Contracts describe small compositions, the fixtures, for cases that need several components | in the contract, per platform | in the contract, so that all platforms test the same | agent's call, new |
| D66 | Spinner is built in step 1 | step 1, step 2 | step 1, because Button shows it | agent's call, new |
| D67 | The pictures of the web and Flutter come from Linux, those of egui from Windows | one system, one per platform | one per platform: letters and edges differ between systems, and egui always finds a software renderer on Windows | agent's call, new |
| D68 | While a dialog is open, toasts can be seen but not pressed | not pressable, pressable | not pressable: the browser shuts off everything outside a modal `<dialog>`, and the platforms stay alike | agent's call, new |
| D69 | A press outside closes one panel, the topmost | one, all | one | agent's call, new |
| D70 | The chosen colour circle has a check mark besides its ring | ring, ring and check | ring and check: the focus line is a ring too | agent's call, new |
| D71 | The pictures of the web and Flutter are made in WSL on the user's machine, and GitHub checks them again in a pull request | WSL, GitHub only | WSL: free, and without a push | user |
| D72 | GitHub Actions runs on pull requests and on `main`, a newer run cancels the older one, and no minutes are bought | those, every push, by hand | those: the allowance pays for Linux and Windows too | user |
| D73 | Text fields, Select, Combobox, Field, Card, Item and Separator fill the width of their parent | fill, as wide as the content, an option | fill | user, from a list |
| D74 | Actions of a dialog that do not fit wrap, and a Toggle Group that does not fit scrolls | wrap, ellipsis, below each other | wrap | user, from a list |
| D75 | A long Toast wraps. Toasts behind the front one have its size and show no text | | | user, from a list |
| D76 | The colour circles have a line, because Amber (1.99) and Green (2.39) miss 3:1 in light | a line, a written exception | a line | user, from a list |
| D77 | The row of a submenu has an arrow. In Flutter, the row that leads back is announced as "Back" | with, without | with | user, from a list |
| D78 | Cards from the bottom are at most 416 wide | 416, the whole width | 416 | user, from a list |
| D79 | 16 between the commands of S3 on phones, as in the picture | 16, 4 | 16 | user, from a list |
| D80 | A change of `mode` or `primary` jumps | jumps, fades in 160 ms | jumps | user, from a list |
| D81 | Under the pointer, only Button and Toggle change their primary fill | those, everything chosen | those | user, from a list |
| D82 | The builder draws the six icons that no picture shows. The user judges them on the token page | builder, drawings first | builder | user, from a list |
| D83 | A press on the trigger of an open panel closes it | closes, stays open | closes | user, from a list |
| D84 | At an error, every control with the frame of an Input moves sideways once. The error text leaves at once | | | user, from a list |
| D85 | A card from the bottom can be dragged anywhere, on its list only while that is at its top | anywhere, on the title only | anywhere | user, from a list |
| D86 | The user cannot close a `loading` toast | cannot, can | cannot: its result would never show | user, from a list |
| D87 | An amount may have a point or a comma. An empty "Your own" is no error | point and comma, point only | both: some phone keyboards offer only the comma | user, from a list |
| D88 | After "Delete sessions" the page scrolls to the tab General | scrolls, stays | scrolls: the focus is there | user, from a list |
| D89 | New texts: "Could not copy the command.", and "1 character" for one | | | user, from a list |
| D90 | Plain text can be selected on the web and in egui, not in Flutter | as each platform does, everywhere | as each platform does | user, from a list |
| D91 | The theme has a fifth value, `fonts` | theme value, web only, dropped | theme value | user, from a list |
| D92 | `mixed` of a Checkbox has its own event, `onMixedChange` | own event, only `onCheckedChange`, one value with three states | own event | user, from a list |
| D93 | A release stays on the machine until the user pushes it | stays, pushes | stays | user, from a list |
| D94 | The packages are marked "All rights reserved", and publishing is switched off | that, MIT | that | user, from a list |
| D95 | Whoever builds a component accepts its pictures. The user sees all of them after each step | builder, user, nobody | builder | user, from a list |
| D96 | Inside a component, components.md wins over this file | components.md, this file | components.md | agent's call, new |
| D97 | A contract lands before its code, with "Not built yet." for each platform | that, all three platforms at once | that | agent's call, new |
| D98 | The generator measures a part against 3:1 only when the contract names what it stands on and no text stands on it | that, every filled part | that: a Button is recognised by its text | agent's call, new |
| D99 | A component may use another one. What several draw alike stands in `shared` | that, copies | that | agent's call, new |
| D100 | A theme token is read by its group, as in `colors.primaryText` | by group, flat, not public | by group | agent's call, new |
| D101 | The schema of the contracts gets places for delays and distances, keys, the focus line, a long press, selected text and the text size | in the schema, in prose | in the schema | agent's call, new |
| D102 | In the cases, only the events of the component itself count, text is typed letter by letter, and a timer that only waits stands still | | | agent's call, new |
| D103 | When a choice closes a panel, the new value is reported before the closing | value first, closing first | value first | agent's call, new |
| D104 | Names that an application writes: the kinds of menu entries, `toast(…)` in three languages, `multiple` for Toggle Group, the ends of an Input Group, the keys of the words | | | agent's call, new |
| D105 | Rows of a menu or a list show only their highlight. A panel of Tabs and a Toast show the focus line when they have the focus | | | agent's call, new |
| D106 | Enter does nothing in Radio Group and Switch, as in Checkbox | nothing, like Space | nothing | agent's call, new |
| D107 | The kit announces a Toast by its title and description, and the error of a Field with the role status | | | agent's call, new |
| D108 | The small rules for S1 to S5 that this list does not name are in their sections | | | agent's call, new |
| D109 | In the Combobox in Flutter, the label of the active row is announced by itself after an arrow key | that, nothing | that: Flutter has no active descendant | user |
| D110 | A Toast that comes forward again has its whole time again | the whole time, what was left of it | the whole time | user |
| D111 | The toolbar of a text field in Flutter shows only what can act, and a read-only field on iOS gets the kit's toolbar | that, always all four | that | user |
| D112 | The oldest Svelte is 5.46.4, the lowest version that the Vite plugin for Svelte takes | 5.46.4, 5.29 with an older plugin | 5.46.4 | user |
| D113 | A Toggle in a Field keeps its own label, like Checkbox and Switch | | | agent's call, new |

## Left to the builder

- Everything inside a component that no contract names: files, helper functions, private types.
- How each language passes content, triggers and lists, as long as the names of section 9 in [components.md](contracts/components.md) hold.
- Which tests of the web run in which browser, and how the pictures are stored.
- How the fonts are cut, and in which form the icons reach each platform.
- The word list for token names, as long as it holds the names in the token files.
- The layout of the gallery (S6) and of the page that `bun run compare` writes.
- How egui approximates a soft shadow with a negative spread.
- When a spring counts as settled for drawing. Its last frame shows the exact target.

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

## Open questions

None.

## Links

- Mockups: [design-system.png](mockups/design-system.png), [components.png](mockups/components.png), [overlay-motion.png](mockups/overlay-motion.png), [panels-desktop.png](mockups/panels-desktop.png), [panels-phone.png](mockups/panels-phone.png), [settings-desktop.png](mockups/settings-desktop.png), [settings-phone.png](mockups/settings-phone.png), [settings-states.png](mockups/settings-states.png), [design-md.html](mockups/design-md.html), source [pickman.figcraft](mockups/pickman.figcraft)
- Contracts: listed under Constraints, and [DESIGN.md](contracts/DESIGN.md)
- Research notes: [README.md](research/README.md) says how to read them. Used for this spec, besides those linked above: [colour-values.md](research/colour-values.md), [motion-token-practice.md](research/motion-token-practice.md), [design-md-format.md](research/design-md-format.md), [web-layout.md](research/web-layout.md), [rust-layout.md](research/rust-layout.md), [package-consumption.md](research/package-consumption.md), [bun-without-node.md](research/bun-without-node.md)
- Work in the Ryuzi repository, before it uses the kit: its decision record 0001 fixes the look of its terminal program and has to change first. When its host phase starts, it needs a record of its own that names Svelte, egui and Flutter.
- Published copy: none
