import { afterEach, describe, expect, test } from "bun:test"

import { panelStack, type OpenPanel, type PanelKind } from "./panel-stack"

/** As much of an element as the stack asks for, in a window of its own. */
function elementIn(window: EventTarget, inside?: HTMLElement): HTMLElement {
  const element = {
    ownerDocument: { defaultView: window },
    getRootNode: () => ({}),
    around: inside,
    contains(other: { around?: unknown } | undefined): boolean {
      return other !== undefined && (other === element || element.contains(other.around as typeof other))
    },
  }
  return element as unknown as HTMLElement
}

const ends: (() => void)[] = []
afterEach(() => ends.splice(0).forEach((end) => end()))

function open(kind: PanelKind, more: Partial<OpenPanel> = {}): OpenPanel {
  const panel = { kind, element: elementIn(new EventTarget()), ...more }
  ends.push(panelStack.add(panel))
  return panel
}

describe("the stack of the open panels", () => {
  test("has dialogs below other panels, then tooltips, then toasts, whatever came first", () => {
    const toast = open("toast")
    const panel = open("panel")
    const dialog = open("dialog")
    const tooltip = open("tooltip")
    const second = open("panel")
    expect(panelStack.panels).toEqual([dialog, panel, second, tooltip, toast])
  })

  test("has a panel that opens from inside another one above it", () => {
    const panel = open("panel")
    const dialog = open("dialog", { element: elementIn(new EventTarget(), panel.element) })
    expect(panelStack.panels).toEqual([panel, dialog])
  })

  test("brings what stands above to the front again, also when the inner one of two came first", () => {
    const outer = elementIn(new EventTarget())
    const raised: string[] = []
    const inner = open("panel", {
      element: elementIn(new EventTarget(), outer),
      raise: () => void raised.push("inner"),
    })
    const around = open("panel", { element: outer, raise: () => void raised.push("outer") })
    expect(panelStack.panels).toEqual([around, inner])
    expect(raised).toEqual(["inner"])
  })

  test("knows whether a modal panel is among them", () => {
    open("panel")
    expect(panelStack.hasModal).toBe(false)
    const close = panelStack.add({ kind: "dialog", isModal: true, element: elementIn(new EventTarget()) })
    open("tooltip")
    expect(panelStack.hasModal).toBe(true)
    close()
    expect(panelStack.hasModal).toBe(false)
  })

  test("listens to a window once, and no more when the last panel has gone", () => {
    const window = new EventTarget()
    const signals: AbortSignal[] = []
    const add = window.addEventListener.bind(window)
    window.addEventListener = (name: string, hear: unknown, options?: unknown) => {
      signals.push((options as AddEventListenerOptions).signal!)
      add(name, hear as EventListener, options as AddEventListenerOptions)
    }
    const closers = [1, 2].map(() => panelStack.add({ kind: "panel", element: elementIn(window) }))
    const asked = signals.length
    expect(asked).toBeGreaterThan(0)
    closers[0]!()
    expect(signals.some(({ aborted }) => aborted)).toBe(false)
    closers[1]!()
    expect(signals).toHaveLength(asked)
    expect(signals.every(({ aborted }) => aborted)).toBe(true)
  })

  test("gives Escape to the topmost that takes it, and nothing below hears of it", () => {
    const window = new EventTarget()
    const heard: string[] = []
    const say = (name: string) => ({ element: elementIn(window), onEscape: () => void heard.push(name) })
    const press = () => {
      const event = new Event("keydown", { cancelable: true })
      window.dispatchEvent(Object.assign(event, { key: "Escape" }))
      return event.defaultPrevented
    }
    open("panel", say("below"))
    const close = panelStack.add({ kind: "panel", ...say("above") })
    open("toast", { element: elementIn(window) })
    open("panel", { onEscape: () => void heard.push("in another window") })
    expect(press()).toBe(true)
    close()
    press()
    expect(heard).toEqual(["above", "below"])
  })
})
