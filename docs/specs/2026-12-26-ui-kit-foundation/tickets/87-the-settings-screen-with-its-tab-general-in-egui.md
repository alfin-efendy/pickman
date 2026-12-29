---
id: ui-kit-foundation/87
type: story
title: "The settings screen with its tab General in egui"
status: ready-for-agent
blocked_by: [43, 52, 59, 62, 70, 76, 80]
covers: [R27, S1, S5]
areas: [egui/gallery/settings]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 87: The settings screen with its tab General in egui

## Outcome

The gallery has the settings screen with its title, its three tabs and everything on the tab General. Theme, accent, text size and reduced motion change the whole gallery at once, and "Delete all…" asks before it acts. Demo path: run `bun run gallery egui settings`, choose "Dark", open "Accent colour", press "Violet", and see the whole screen change.

## Why

Only a whole screen shows whether the components work together. Spec: ui-kit-foundation R27, S1, S5. `mockups/` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `Theme { mode, primary, motion, words, fonts }`, `theme.apply(ctx)` and `Theme::of(ctx)` in `pickman_egui` (from 12)
- `bun run gallery egui [page]` (from 12)
- `accentFamily(fill, surfaces, mode)` in Dart and `accent_family(fill, surfaces, mode)` in Rust (from 07)
- `Tabs::new(label, items, &mut value)` (from 43)
- `Card::new()` (from 52)
- `Item::new(title)` (from 52)
- `Separator::new()` (from 52)
- `Typography::new(text)` (from 52)
- `Field::new(label)` (from 59)
- `Input::new(&mut value)` (from 56)
- `Textarea::new(&mut value)` (from 56)
- `ToggleGroup::new(items, &mut value)` (from 40)
- `Popover::new(label)` (from 62)
- `Select::new(options, &mut value)` (from 80)
- `Button::new(label)` (from 25)
- `Switch::new(label, &mut checked)` (from 25)
- `pressable(ui, id, rect, options)` in the module `shared` (from 25)
- `paint_icon(ui, Icon::Eye, rect, color)` in the module `theme` (from 12)
- `AlertDialog::new(title, description, action, cancel)` (from 70)
- `Toaster::show(ctx)` and `Toaster::toast(ctx, …)` (from 76)
- `tools/pictures/egui.ts` (from 21)
- The sweeps of egui in `bun run check rust` go over every page of the gallery: rest and a zoom factor of 2 (from 21)

Produces (exact, because 90, 93 and 94 build on it):
- The page `settings` of the gallery has the tabs `general`, `model` and `permissions`, each with three files of its own: what it shows, its state, and its examples with their tests. The frame already holds the state of all three, because a tab that is not shown is not drawn. Until Model and Permissions are built, each shows one line of text.
- Each state of a screen in the spec is one test and one example of the page `settings`, both named after screen and state, such as `S1 Too long`. The one state of S5 is `S5 Question`. The names are the same on the three platforms, so `bun run compare` puts the examples side by side. They stand in the gallery of the platform and not in `design/gallery/`. The window of an example is as high as its content. On the web and in egui it is 1200 wide, and each example has a second one, 390 wide, with the word `narrow` behind its name.

## Acceptance criteria

- [ ] AC1 Given the screen opens, then it shows the tab General with every text, value and order of S1. It fills the window, without the list of pages and the three switches of the gallery. Nothing has the focus, and nothing moves. Verify: the test `S1 Default`.
- [ ] AC2 Given a screen reader, then the list of tabs is called "Settings", the trigger of the accent "Accent colour: Black and white", and its panel "Accent colour". After another choice the trigger is called by the new name, or by the value that was typed. Verify: a test with the harness of the tree for screen readers.
- [ ] AC3 Given Tab from the start of the screen, then the focus goes to the list of tabs and then through the controls of the chosen tab, in the order of reading. Verify: the test `S1 Keyboard order`.
- [ ] AC4 Given a new Theme, a new accent and "Reduce motion", then the whole gallery has each of them in the next frame, and keeps them on another page. Verify: a test with the harness.
- [ ] AC5 Given `#7C4DFF` typed into "Your own", then the accent acts with the last digit, and the trigger shows the text as it was typed. When the circle "Green" is then pressed, the field is empty, the trigger says "Green", and the panel stays open. Verify: a test with the harness.
- [ ] AC6 Given `#0285f` in "Your own", when the field loses the focus, then the error "Enter a colour like #0285f7." shows, and the old accent stays. An empty field shows no error. Verify: the test `S1 Wrong colour`.
- [ ] AC7 Given 2,012 characters in the instructions, then the error "Shorten this by 12 characters." shows while the user types, and was announced once. With 2,001 it says "1 character", and with 2,000 the description is back. Verify: the test `S1 Too long`.
- [ ] AC8 Given "Extra large", then the gallery has the zoom factor 1.3. "Default" and "Follow the system" both have 1, because egui cannot read a text size of the system. Verify: a test with the harness for the five choices.
- [ ] AC9 Given "Delete all…", then the question of S5 opens with the focus on "Keep them". Escape and "Keep them" close it without a change, and the focus is on "Delete all…" again. Verify: the tests `S5 Question` and `S5 Keyboard keep`.
- [ ] AC10 Given "Delete sessions", then the row says "No sessions on this device.", its button is disabled, and a success toast says "1,284 sessions deleted". The focus is on the tab General, and the page has scrolled to it. Verify: the tests `S1 Deleted` and `S5 Keyboard delete`.
- [ ] AC11 Given the accent panel, then each of the six circles is a button with the name of its colour and the state pressed. The chosen one has the icon `check` and a line around it, and its focus line stands outside of that line. The line of a circle has the `outline` that the accent rule gives for its colour. Verify: a test with the harness, and the picture of the panel.
- [ ] AC12 Given a window of 640, then the content is one column in the middle, at most 720 wide, and Theme and Text size stand beside their texts. There are 48 above and below it, 32 at its sides and 24 between the cards, and the Select is 208 wide. Verify: a test with the harness.
- [ ] AC13 Given a window of 639, then the tabs and the Theme group take the whole width, and Theme and Text size stand below their texts. There are 16 at the sides, above, and between the cards, and 32 below. Verify: a test with the harness.
- [ ] AC14 Given the pictures of each state of S1 and S5, in light and in dark, then each was looked at beside `mockups/settings-desktop.png`, the accent panel beside `mockups/overlay-motion.png`, and the question beside `mockups/panels-desktop.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC15 The styles of the screen use only `DESIGN.md` tokens and the sizes that S1 and S5 name: no other literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The page `settings` of the gallery, driven as a user drives it: tests with the harness under the names of the criteria.

## Edge cases to pin

- Characters are counted as Unicode code points, so "😀" counts as one on every platform.
- `0285f7` without `#` and `#28f` are no complete values.
- "System" is chosen, and the system changes between light and dark: the screen follows.
- "Black and white" brings back the pair of the kit, one colour for light and one for dark.
- The gallery starts again: everything is as in the pictures, because nothing is stored.
- The dark pictures of this page are made with `mode` `system` and a dark system, so that Theme stands on "System".
- A new zoom factor changes the width of the window in points, so it can cross 640.

## Scope

Owns: the frame of the settings screen, its tab General, the accent panel and the question of S5.
Touches shared: a component on this platform, where the screen shows a mistake in it.
Out of scope: the tabs Model (90) and Permissions (93), and the walk with a screen reader (94).

## Hints (may be stale)

- The accent rule is public in the crate `pickman-behavior`.

## Open questions

None.
