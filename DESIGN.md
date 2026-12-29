---
version: alpha
name: pickman
description: One quiet, monochrome look for the web, phones and the desktop, with one colour that the application chooses.
colors:
  light:
    background: "#fcfcfc"
    card: "#f5f5f5"
    foreground: "#0b0b0b"
    muted-foreground: "#626262"
    border: "#0b0b0b0f"
    border-strong: "#0b0b0b1f"
    outline: "#7e7e7e"
    ring: "#626262"
    hover: "#0b0b0b12"
    pressed: "#0b0b0b1a"
    selection: "#17171740"
    scrim: "#00000066"
    primary: "#171717"
    on-primary: "#ffffff"
    primary-hover: "#2e2e2e"
    primary-pressed: "#454545"
    destructive: "#ee343b"
    destructive-text: "#c60020"
    destructive-outline: "#ed333b"
    destructive-tint: "#ee343b1a"
    success: "#00be6a"
    success-text: "#007640"
    success-outline: "#009753"
    success-tint: "#00be6a1a"
    warning: "#f9a300"
    warning-text: "#935e00"
    warning-outline: "#ba7800"
    warning-tint: "#f9a3001a"
  dark:
    background: "#151515"
    card: "#1c1c1c"
    foreground: "#f2f2f2"
    muted-foreground: "#989898"
    border: "#ffffff0d"
    border-strong: "#ffffff1a"
    outline: "#7a7a7a"
    ring: "#989898"
    hover: "#f2f2f212"
    pressed: "#f2f2f21a"
    selection: "#f5f5f540"
    scrim: "#00000066"
    primary: "#f5f5f5"
    on-primary: "#000000"
    primary-hover: "#dfdfdf"
    primary-pressed: "#c8c8c8"
    destructive: "#ee343b"
    destructive-text: "#ff4e4e"
    destructive-outline: "#ee343b"
    destructive-tint: "#ee343b1a"
    success: "#00be6a"
    success-text: "#00be6a"
    success-outline: "#00be6a"
    success-tint: "#00be6a1a"
    warning: "#f9a300"
    warning-text: "#f9a300"
    warning-outline: "#f9a300"
    warning-tint: "#f9a3001a"
typography:
  display:
    fontFamily: Inter
    fontSize: 48px
    fontWeight: 600
    lineHeight: 48px
    letterSpacing: -0.025em
  title:
    fontFamily: Inter
    fontSize: 30px
    fontWeight: 500
    lineHeight: 36px
    letterSpacing: -0.025em
  heading:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: 500
    lineHeight: 28px
    letterSpacing: -0.025em
  subheading:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: 500
    lineHeight: 24px
    letterSpacing: 0em
  body:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0em
  label:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0em
  caption:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0em
  caption-strong:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0em
  micro:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0em
  code:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0em
rounded:
  mark: 6px
  row: 8px
  panel: 16px
  container: 24px
  full: 999px
spacing:
  s2: 2px
  s4: 4px
  s6: 6px
  s8: 8px
  s12: 12px
  s16: 16px
  s20: 20px
  s24: 24px
  s32: 32px
motion:
  colour:
    duration: 160ms
    timingFunction: "cubic-bezier(0.4, 0, 0.2, 1)"
  enter-small:
    duration: 200ms
    timingFunction: "cubic-bezier(0.16, 1, 0.3, 1)"
  enter-fade:
    duration: 120ms
    timingFunction: "cubic-bezier(0.16, 1, 0.3, 1)"
  leave:
    duration: 160ms
    timingFunction: "cubic-bezier(0.16, 1, 0.3, 1)"
  draw:
    duration: 300ms
    timingFunction: "cubic-bezier(0.16, 1, 0.3, 1)"
springs:
  press:
    stiffness: 500
    damping: 30
    mass: 0.6
  swap:
    stiffness: 460
    damping: 30
    mass: 0.55
  glide:
    stiffness: 360
    damping: 32
    mass: 0.6
  pill:
    stiffness: 245
    damping: 36
    mass: 1.2
  unroll:
    stiffness: 685.4
    damping: 46.1
    mass: 1
  panel:
    stiffness: 420
    damping: 40
    mass: 0.5
  sheet:
    stiffness: 380
    damping: 40
    mass: 0.8
components:
  button-primary-light:
    backgroundColor: "{colors.light.primary}"
    textColor: "{colors.light.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: 40px
    padding: 0 20px
  button-primary-dark:
    backgroundColor: "{colors.dark.primary}"
    textColor: "{colors.dark.on-primary}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    height: 40px
    padding: 0 20px
  card-light:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.foreground}"
    rounded: "{rounded.panel}"
    padding: 24px
  card-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.foreground}"
    rounded: "{rounded.panel}"
    padding: 24px
  caption-light:
    backgroundColor: "{colors.light.card}"
    textColor: "{colors.light.muted-foreground}"
    typography: "{typography.caption}"
  caption-dark:
    backgroundColor: "{colors.dark.card}"
    textColor: "{colors.dark.muted-foreground}"
    typography: "{typography.caption}"
---

# pickman

This file is the readable half of the design. In the block above, the generator writes `colors`, `typography`, `rounded`, `spacing` and `springs` from `design/tokens/`. `motion`, `components` and the text below are written by hand, and the check compares the values in the first two with the tokens. Exact values per component stand in `design/components/`. Where this text and those files differ, the files win.

## Overview

pickman is a tool's look, not a stage. Everything is black, white and grey, so that the content and the one accent colour carry the meaning. Surfaces are flat and lines are thin. What the user touches answers at once and settles without a wobble.

It has the same names, values and behaviour in Svelte, Flutter and egui. It adapts where the hand differs from the mouse: controls grow on phones, and dialogs and lists come up from the lower edge. The text keeps its size.

## Colors

- **One accent.** `primary` is near-black in light and near-white in dark until an application chooses its own. An application gives one colour, and the kit works out the text on it, its hover and pressed fills, its version for text and its version for lines.
- **Chosen means primary.** A chosen tab, a checked box and a switch that is on are filled with `primary`. There is no other colour for "selected".
- **Red, green and amber are for meaning only**: danger, success, warning. Their pure colours are too light for text, so text uses the `-text` version.
- **Hover and pressed are a veil** of the text colour at 7% and 10% over whatever is below, not colours of their own.
- **Lines come in three strengths.** `border` separates and is meant to be hardly there. `border-strong` marks something that can be pressed. `outline` marks a control that would be invisible without it: an empty checkbox, a radio button, a switch that is off.
- **Light and dark are drawn, not inverted.** Every name has a value in both.

## Typography

Inter for everything, JetBrains Mono for what a machine reads: commands, keys, code. Both ship with the kit.

Ten styles, the same on every platform. Weight 500 marks a name, 400 is for reading, 600 for `display` only. `title` stands once on a page, `heading` titles a dialog, `subheading` a card. Numbers that change in place use tabular figures.

## Layout

- Distances come from the `spacing` steps:
  - 2 ties a name to its description.
  - 6 to 8 joins the parts of a control.
  - 12 separates choices.
  - 16 separates the rows of a card.
  - 20 separates the fields of a form.
  - 24 separates the cards of a page.
- A page of settings is one column of 720, 32 from the sides. On phones it keeps 16.
- Controls are 32, 40 or 48 high, and 40, 48 or 56 in Flutter. Heights are minimums: they grow with the user's text size.

## Elevation & Depth

The page is flat. Cards have a line and no shadow. Only what floats has one: `0 8px 24px -8px` black at 16% for menus, lists, popovers, tooltips and toasts, `0 25px 50px -12px` black at 25% for dialogs. Behind a dialog lies black at 40%, in both themes, without a blur.

## Shapes

Controls are pills. Panels and cards have corners of 16, what comes from the lower edge of a phone and fields with several lines have 24, rows 8, the checkbox 6. The corner inside a corner is the outer one minus the distance between them: a row 8 inside a panel of 16 has 8.

## Motion & Micro-interaction

Motion shows where something came from, never more.

- What travels, is pressed or dragged moves on a **spring**, so that a new target can take over halfway.
- What appears fades in and makes a small hop, 8 at most, with a duration. A dialog is the exception: it rises 20, on its spring. Leaving is quicker than entering.
- Colours change in 160 ms.
- Panels open apart from their trigger. A list unrolls from the trigger's edge and then lets go of it. The trigger never turns into the panel.
- A menu or a list that the keyboard opens is there at once.
- With reduced motion, everything jumps to its place. Only fades and colours stay.

## Voice & Content Strategy

- Write as you would tell a colleague: "The agent runs it without asking."
- A label names the thing, a button the action: "Add command", not "OK".
- An ellipsis on a button says that a question comes first: "Delete all…".
- A question names what is at stake: "Delete 1,284 sessions?" Its answers say what happens: "Delete sessions", "Keep them".
- An error says what to do next: "Enter an amount of 0 or more."
- An empty list says what its emptiness means: "None yet. The agent asks before every command."

## Components

Each component has one contract with its options, sizes, colours, keys and roles, and one page of documentation made from it. Take the component that fits before you build a new one, and give it options before you give it styles.

## Do's and Don'ts

- Do use one primary button per view. A second action is `outline`, `secondary` or `ghost`.
- Do put a label on every control, also when only the icon shows.
- Do let a setting act at once, and offer "Undo" where that can hurt. Do ask first only when there is no way back.
- Don't use the accent for decoration, or for focus: the focus line is grey in every theme, so that it is seen beside any accent.
- Don't show a state by colour alone. A chosen row has a check, an error has a text.
- Don't put a shadow on something that does not float.
- Don't add a colour, a size or a duration that has no token. When one is missing, that is a question about the design.
- Don't blur what lies behind a panel.
