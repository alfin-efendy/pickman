import { untrack } from "svelte"

/**
 * Keeps the focus on the entry that has it while the application sorts the entries or adds one: a browser
 * takes it from an element that changes its place on the page. `order` is what changes then, and `within` the
 * element around the entries. Call it while the component starts.
 */
export function keepFocus(order: () => unknown, within: () => HTMLElement | undefined): void {
  let held: { element: HTMLElement; isLined: boolean } | undefined

  const focused = (group: HTMLElement) =>
    (group.getRootNode() as Document | ShadowRoot).activeElement as HTMLElement | null

  $effect.pre(() => {
    order()
    untrack(() => {
      const group = within()
      const element = group && focused(group)
      held =
        element && group.contains(element)
          ? { element, isLined: element.hasAttribute("data-state-focus") }
          : undefined
    })
  })

  $effect(() => {
    order()
    untrack(() => {
      const group = within()
      if (!held || !group?.contains(held.element) || focused(group) === held.element) return
      held.element.focus({ preventScroll: true, focusVisible: held.isLined } as FocusOptions)
    })
  })
}
