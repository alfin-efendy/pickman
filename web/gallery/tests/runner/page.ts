// The page of one case: an application with nothing but the component, in the middle of a page. The
// runner reaches it as `stage`. The clock comes first, so that nothing finds the one of the browser.

import * as clock from "./clock"

import { Theme } from "@pickman/svelte/theme"
import { flushSync, mount, unmount, type Component, type ComponentProps } from "svelte"
import { version } from "svelte/package.json"

import type { Contract } from "../../../../tools/contracts/types"
import { Looping } from "../../../svelte/src/theme/looping"
import type { Values } from "../../src/options"
import { startListening, textOf } from "./live"
import Application from "./page.svelte"
import * as parts from "./parts"

/** What the runner puts into the page. */
export type Scene = {
  contract: Contract
  /** The folder of the component, such as `dropdown-menu`. */
  component: string
  fixture?: string
  options?: Values
  theme?: Omit<ComponentProps<typeof Theme>, "children">
}

/** Finds a component or a fixture. A name that it does not know gives nothing. */
export type Find = (scene: Scene) => Component<Values> | undefined

/** Opens the page for the components that `find` knows. */
export function openStage(find: Find) {
  clock.countLoopsWith(() => Looping.running)

  const errors: string[] = []
  const say = (error: unknown) => void errors.push(error instanceof Error ? error.message : String(error))
  window.addEventListener("error", (event) => say(event.error ?? event.message))
  window.addEventListener("unhandledrejection", (event) => say(event.reason))

  const events: unknown[][] = []
  let application: { set: (changes: Values) => void; current: () => Values } | undefined
  let said: string[] = []

  /** Whether a part can be seen now. */
  const isSeen = (name: string) => {
    const part = parts.partCalled(name)
    return part !== undefined && parts.seenOf(part) !== undefined
  }

  const stage = {
    /** The Svelte that this page runs on. */
    version,

    /** Mounts what the scene asks for. Gives what is wrong with it, or nothing. */
    async open(scene: Scene): Promise<string | undefined> {
      const component = find(scene)
      const { name } = scene.contract
      if (!component) return `${name} has no ${scene.fixture ? `fixture ${scene.fixture}` : "component"} here`
      parts.nameParts(Object.keys(scene.contract.parts))
      // A letter that no page has drawn yet would be measured in another font.
      await Promise.all([...document.fonts].map((face) => face.load()))
      try {
        application = mount(Application, {
          target: document.body,
          props: { ...scene, component, onEvent: (...event: unknown[]) => void events.push(event) },
        })
        flushSync()
      } catch (error) {
        say(error)
      }
      said = startListening()
      await clock.draw()
      return undefined
    },

    /** Takes the component away. It has to go without a fault. Gives what it leaves behind on the clock. */
    async close(): Promise<ReturnType<typeof clock.pending>> {
      try {
        if (application) await unmount(application)
      } catch (error) {
        say(error)
      }
      await clock.draw()
      return clock.pending()
    },

    async set(changes: Values): Promise<void> {
      application?.set(changes)
      flushSync()
    },

    draw: clock.draw,
    wait: clock.wait,
    asksForFrames: clock.asksForFrames,
    waiting: clock.waiting,

    /** Lets all motion end, loops aside. False: something moves for ever. */
    settle: () => clock.whileMoving(() => false),

    /** Lets everything run out that comes once. Gives what runs after that, or nothing. */
    unrest: clock.unrest,

    /** Waits while something moves, until the part can be seen. Gives where a step strikes it then. */
    async reach(name: string): Promise<parts.Strike | undefined> {
      await clock.whileMoving(() => isSeen(name))
      return parts.strikeOf(name)
    },

    /** Gives the focus to a part, as a key does. False: nothing in it takes the focus. */
    focus(name: string): boolean {
      const element = parts.focusableOf(name)
      element?.focus({ focusVisible: true } as FocusOptions)
      return element !== undefined
    },

    isSeen,
    focusedPart: parts.focusedPart,
    selectedText: parts.selectedText,

    /** Where a part is, whether it can be seen there or not. */
    boxOf(name: string) {
      const part = parts.partCalled(name)
      return part && { ...parts.boxOf(part), isRightToLeft: parts.isRightToLeft(part) }
    },

    /** For the tree of the browser: the element of a part, and the text that is read out of one. */
    partCalled: parts.partCalled,
    textOf,

    /** What came out of the component since the start. */
    outcome: () => ({ options: { ...application?.current() }, events, said, errors }),
  }
  Object.assign(window, { stage })
  return stage
}

export type Stage = ReturnType<typeof openStage>
