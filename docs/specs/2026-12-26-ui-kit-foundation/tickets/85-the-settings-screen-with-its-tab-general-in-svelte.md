---
id: ui-kit-foundation/85
type: story
title: "The settings screen with its tab General in Svelte"
status: ready-for-agent
blocked_by: [41, 50, 57, 60, 68, 74, 78]
covers: [R27, S1, S5]
areas: [web/gallery/settings]
size: M
risk: low
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 85: The settings screen with its tab General in Svelte

## Outcome

The gallery has the settings screen with its title, its three tabs and everything on the tab General. Theme, accent, text size and reduced motion change the whole gallery at once, and "Delete all…" asks before it acts. Demo path: run `bun run gallery web settings`, choose "Dark", open "Accent colour", press "Violet", and see the whole screen change.

## Why

Only a whole screen shows whether the components work together. Spec: ui-kit-foundation R27, S1, S5. `mockups/` stands beside the spec, in `docs/specs/2026-12-26-ui-kit-foundation/`.

## Interfaces

Consumes (exists at this ticket's base):
- `Theme` and `getTheme()` from `@pickman/svelte/theme` (from 10)
- `bun run gallery web [page]` (from 10)
- `accentFamily(fill, surfaces, mode)`, `contrast(a, b)` and `over(top, surface)` in `web/svelte/src/behavior/accent.ts` (from 01)
- `Tabs` from `@pickman/svelte/tabs` (from 41)
- `Card` from `@pickman/svelte/card` (from 50)
- `Item` from `@pickman/svelte/item` (from 50)
- `Separator` from `@pickman/svelte/separator` (from 50)
- `Typography` from `@pickman/svelte/typography` (from 50)
- `Field` from `@pickman/svelte/field` (from 57)
- `Input` from `@pickman/svelte/input` (from 54)
- `Textarea` from `@pickman/svelte/textarea` (from 54)
- `ToggleGroup` from `@pickman/svelte/toggle-group` (from 38)
- `Popover` from `@pickman/svelte/popover` (from 60)
- `Select` from `@pickman/svelte/select` (from 78)
- `Button` from `@pickman/svelte/button` (from 23)
- `Switch` from `@pickman/svelte/switch` (from 23)
- `pressable(options)` in the folder `shared` (from 23)
- `Icon` from `@pickman/svelte/theme` (from 10)
- `AlertDialog` from `@pickman/svelte/alert-dialog` (from 68)
- `Toaster` and `toast({ … })` from `@pickman/svelte/toast` (from 74)
- `tools/pictures/web.ts` (from 19)
- The sweeps of the web in `bun run check web` go over every page of the gallery: rest, text at 200% and the page without JavaScript (from 19)

Produces (exact, because 88, 91 and 94 build on it):
- The page `settings` of the gallery has the tabs `general`, `model` and `permissions`, each with three files of its own: what it shows, its state, and its examples with their tests. The frame already holds the state of all three, because a tab that is not shown is not drawn. Until Model and Permissions are built, each shows one line of text.
- Each state of a screen in the spec is one test and one example of the page `settings`, both named after screen and state, such as `S1 Too long`. The one state of S5 is `S5 Question`. The names are the same on the three platforms, so `bun run compare` puts the examples side by side. They stand in the gallery of the platform and not in `design/gallery/`. The window of an example is as high as its content. On the web and in egui it is 1200 wide, and each example has a second one, 390 wide, with the word `narrow` behind its name.

## Acceptance criteria

- [ ] AC1 Given the screen opens, then it shows the tab General with every text, value and order of S1. It fills the window, without the list of pages and the three switches of the gallery. Nothing has the focus, and nothing moves. Verify: the test `S1 Default`.
- [ ] AC2 Given a screen reader, then the list of tabs is called "Settings", the trigger of the accent "Accent colour: Black and white", and its panel "Accent colour". After another choice the trigger is called by the new name, or by the value that was typed. Verify: a browser test of the tree for screen readers.
- [ ] AC3 Given Tab from the start of the screen, then the focus goes to the list of tabs and then through the controls of the chosen tab, in the order of reading. Verify: the test `S1 Keyboard order`.
- [ ] AC4 Given a new Theme, a new accent and "Reduce motion", then the whole gallery has each of them in the next frame, and keeps them on another page. Verify: a browser test.
- [ ] AC5 Given `#7C4DFF` typed into "Your own", then the accent acts with the last digit, and the trigger shows the text as it was typed. When the circle "Green" is then pressed, the field is empty, the trigger says "Green", and the panel stays open. Verify: a browser test.
- [ ] AC6 Given `#0285f` in "Your own", when the field loses the focus, then the error "Enter a colour like #0285f7." shows, and the old accent stays. An empty field shows no error. Verify: the test `S1 Wrong colour`.
- [ ] AC7 Given 2,012 characters in the instructions, then the error "Shorten this by 12 characters." shows while the user types, and was announced once. With 2,001 it says "1 character", and with 2,000 the description is back. Verify: the test `S1 Too long`.
- [ ] AC8 Given "Extra large", then the root has a font size of 20.8 px, and every text and the height of every control is 130% as large. Widths, padding and gaps stay. "Default" is 16 px, and "Follow the system" is the text size of the browser. Verify: a browser test for the five choices.
- [ ] AC9 Given "Delete all…", then the question of S5 opens with the focus on "Keep them". Escape and "Keep them" close it without a change, and the focus is on "Delete all…" again. Verify: the tests `S5 Question` and `S5 Keyboard keep`.
- [ ] AC10 Given "Delete sessions", then the row says "No sessions on this device.", its button is disabled, and a success toast says "1,284 sessions deleted". The focus is on the tab General, and the page has scrolled to it. Verify: the tests `S1 Deleted` and `S5 Keyboard delete`.
- [ ] AC11 Given the accent panel, then each of the six circles is a button with the name of its colour and the state pressed. The chosen one has the icon `check` and a line around it, and its focus line stands outside of that line. The line of a circle has the `outline` that the accent rule gives for its colour. Verify: a browser test, and the picture of the panel.
- [ ] AC12 Given a window of 640, then the content is one column in the middle, at most 720 wide, and Theme and Text size stand beside their texts. There are 48 above and below it, 32 at its sides and 24 between the cards, and the Select is 208 wide. Verify: a browser test.
- [ ] AC13 Given a window of 639, then the tabs and the Theme group take the whole width, and Theme and Text size stand below their texts. There are 16 at the sides, above, and between the cards, and 32 below. Verify: a browser test.
- [ ] AC14 Given the pictures of each state of S1 and S5, in light and in dark, then each was looked at beside `mockups/settings-desktop.png` and `mockups/settings-phone.png`, the accent panel beside `mockups/overlay-motion.png`, and the question beside `mockups/panels-desktop.png`. What differs is mended or listed with its reason. Verify: the list in the pull request.
- [ ] AC15 The styles of the screen use only `DESIGN.md` tokens and the sizes that S1 and S5 name: no other literal colour, type size, spacing or radius. Verify: `bunx --bun @google/design.md lint DESIGN.md` exits 0, and the review of the diff finds no hard-coded style value.

## Test seam

The page `settings` of the gallery, driven as a user drives it: browser tests under the names of the criteria.

## Edge cases to pin

- Characters are counted as Unicode code points, so "😀" counts as one on every platform.
- `0285f7` without `#` and `#28f` are no complete values.
- "System" is chosen, and the system changes between light and dark: the screen follows.
- "Black and white" brings back the pair of the kit, one colour for light and one for dark.
- The gallery starts again: everything is as in the pictures, because nothing is stored.
- The dark pictures of this page are made with `mode` `system` and a dark system, so that Theme stands on "System".
- The page can be read without JavaScript, with the tab General open.

## Scope

Owns: the frame of the settings screen, its tab General, the accent panel and the question of S5.
Touches shared: a component on this platform, where the screen shows a mistake in it.
Out of scope: the tabs Model (88) and Permissions (91), and the walk with a screen reader (94).

## Hints (may be stale)

- The gallery stands in the same workspace, so it takes the accent rule from the source of the package. An application has no path to it.

## Open questions

None.
