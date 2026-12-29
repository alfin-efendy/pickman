// What the look file of the contract with every form has to hold, worked out by hand from
// tools/contracts/test/every-form.json.

/** The types of its options. This file compiles only when each of them is the one written here. */
export const everyType = `
  import type { Snippet } from "svelte"
  import type { IconName } from "../tokens/icons"
  import { toggleGroupMotion } from "./look"
  import type * as look from "./look"
  import type { Transition } from "../behavior/spring"

  type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
  const same = <A, B>(is: Same<A, B>) => void is

  same<look.ToggleGroupVariant, "primary" | "ghost">(true)
  same<look.ToggleGroupEntry["kind"], "action" | "radio" | "submenu" | "separator">(true)
  same<
    look.ToggleGroupAction,
    {
      kind: "action"
      label: string
      icon?: IconName | Snippet | undefined
      destructive?: boolean | undefined
      onPress?: (() => void) | undefined
    }
  >(true)
  same<
    look.ToggleGroupRadio,
    {
      kind: "radio"
      value?: string | undefined
      onValueChange?: ((value: string) => void) | undefined
      options?: look.ToggleGroupRadioItem[] | undefined
    }
  >(true)
  same<look.ToggleGroupRadioItem, { value: string; label: string; disabled?: boolean | undefined }>(true)
  same<
    look.ToggleGroupSubmenu,
    { kind: "submenu"; label: string; items?: look.ToggleGroupEntry[] | undefined }
  >(true)
  same<look.ToggleGroupSeparator, { kind: "separator" }>(true)
  same<look.ToggleGroupUndo, { label: string; onPress?: (() => void) | undefined }>(true)

  type Options = look.ToggleGroupOptions
  same<Options["label"], string | undefined>(true)
  same<Options["items"], look.ToggleGroupEntry[]>(true)
  same<Options["pressed"], boolean | undefined>(true)
  same<Options["onPressedChange"], ((value: boolean) => void) | undefined>(true)
  same<Options["variant"], look.ToggleGroupVariant | undefined>(true)
  same<Options["icon"], IconName | Snippet | undefined>(true)
  same<Options["rows"], number | undefined>(true)
  same<Options["undo"], look.ToggleGroupUndo | undefined>(true)
  same<Options["control"], string | undefined>(true)
  same<Options["loading"], boolean | undefined>(true)
  same<Options["disabled"], boolean | undefined>(true)
  same<Options["name"], string | undefined>(true)
  same<Options["onSubmit"], (() => void) | undefined>(true)
  // The trigger is a component of its own, so nobody gives it as a property.
  same<Options["trigger"], undefined>(true)
  same<Options["children"], Snippet | undefined>(true)

  const one: Options = { items: [], value: "a", onValueChange: (value: string) => void value }
  const none: Options = { items: [], value: null, multiple: false }
  const several: Options = {
    items: [],
    multiple: true,
    value: ["a", "b"],
    onValueChange: (value: string[]) => void value,
  }
  // @ts-expect-error: a list only while multiple is on
  const wrong: Options = { items: [], value: ["a"] }
  // @ts-expect-error: and then nothing else
  const crooked: Options = { items: [], multiple: true, value: "a" }
  // @ts-expect-error: items is required
  const empty: Options = {}
  void [one, none, several, wrong, crooked, empty]

  // What the behaviour layer moves with takes each movement as it stands.
  const { controlScale, controlFill, markX, controlX } = toggleGroupMotion
  const transitions: Transition[] = [controlScale, controlFill, markX, controlX].map((one) => one.transition)
  void transitions
`

const UNROLL = { stiffness: 685.4, damping: 46.1, mass: 1 }

export const everyMovement = {
  controlScale: { transition: { stiffness: 500, damping: 30, mass: 0.6 }, reduced: "jump" },
  markX: {
    if: { multiple: false },
    unit: "px",
    from: 0,
    to: 20,
    transition: { stiffness: 800, damping: 80, mass: 4 },
    reduced: "jump",
  },
  controlFill: { transition: { duration: 160, curve: [0.4, 0, 0.2, 1] }, reduced: "keep" },
  controlX: {
    unit: "px",
    values: [0, -6, 6, -4, 4, -2, 0],
    transition: { duration: 450, curve: [0, 0, 1, 1] },
    delay: 40,
    reduced: "jump",
  },
  faceHeight: { unit: "share", from: 0, to: 1, transition: UNROLL, reduced: "jump" },
  faceOpacity: { follows: "faceHeight", values: [0, 1, 1], at: [0, 0.12, 1], reduced: "keep" },
  markTurn: {
    from: 0,
    to: 360,
    transition: { duration: 1000, curve: [0, 0, 1, 1] },
    loop: true,
    reduced: "pulse",
  },
  markOpacity: {
    values: [1, 0.4, 1],
    transition: { duration: 1400, curve: [0.77, 0, 0.175, 1] },
    loop: true,
    reduced: "keep",
  },
}

/** Without dragSpeed, which only Flutter has. */
export const everyNumber = { pageRows: 10, edge: 8, opensAfter: 120, smaller: 0.05 }

export const everyDefault = {
  multiple: false,
  value: null,
  pressed: false,
  variant: "primary",
  rows: 3,
  loading: false,
  disabled: false,
}

/** The defaults within the entries of its lists. The other kinds, and the group undo, have none. */
export const everyDefaultWithin = {
  toggleGroupActionDefaults: { destructive: false },
  toggleGroupRadioItemDefaults: { disabled: false },
}
