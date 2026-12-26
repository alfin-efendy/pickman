// A small sound contract for the tests of the reader. A test breaks one thing in it.

import { readContract, readGallery } from "../read"
import type { Contract } from "../types"

/** A value of JSON that a test may change anywhere, also where a sound contract has nothing. */
export type Loose = any

export const PLACE = "trial.json"

export function trial(change: (contract: Loose) => void = () => {}): Loose {
  const contract: Loose = {
    name: "Trial",
    use: "Stands in for a component.",
    platforms: { web: "Not built yet.", flutter: "Not built yet.", egui: "Not built yet." },
    options: {
      label: { type: "string", required: true },
      variant: { type: "enum", values: ["primary", "ghost"], default: "primary" },
      pressed: { type: "boolean", default: false, event: "onPressedChange" },
      items: {
        type: "list",
        entries: {
          action: { label: { type: "string", required: true }, onPress: { type: "event" } },
          check: { label: { type: "string", required: true }, on: { type: "boolean", default: false } },
        },
      },
    },
    events: { onPress: "A click." },
    parts: {
      control: { fill: { variant: { primary: "{color.primary.fill}", ghost: "none" } } },
      label: {
        on: "control",
        color: { variant: { primary: "{color.primary.on}", ghost: "{color.foreground}" } },
      },
      row: { height: { entry: { action: 32, check: { on: { true: 40, false: 32 } } } } },
    },
    motion: [{ what: "control.scale", when: "pressed", spring: "{motion.spring.press}" }],
    access: { role: "button", name: "label" },
    fixtures: { pair: { about: "Beside a Button.", uses: { other: "Button", later: "Tabs" } } },
    cases: [
      {
        it: "is announced",
        with: { label: "Save" },
        do: [],
        expect: { access: { role: "button", name: "Save" } },
      },
    ],
  }
  change(contract)
  return contract
}

/** What the reader refuses in the trial contract with one change, as "place: reason". */
export function refusalsOf(change?: (contract: Loose) => void): string[] {
  return readContract(trial(change), { place: PLACE }).refusals.map(
    ({ place, reason }) => `${place}: ${reason}`,
  )
}

/** What the reader refuses in examples for the trial contract, as "place: reason". */
export function refusalsOfExamples(...examples: Loose[]): string[] {
  const contract = trial() as Contract
  return readGallery({ examples }, contract, { place: PLACE }).refusals.map(
    ({ place, reason }) => `${place}: ${reason}`,
  )
}
