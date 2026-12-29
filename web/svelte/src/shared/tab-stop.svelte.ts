/** The one entry of a group that stands in the order of Tab. */
export type TabStop = {
  /** Its value, or nothing while all are disabled. */
  readonly value: string | undefined
  /** An entry has got the focus. */
  enter(value: string): void
  /** An entry has lost it. */
  leave(): void
}

type Options = {
  readonly entries: () => readonly { readonly value: string; readonly disabled?: boolean | undefined }[]
  readonly chosen: () => readonly string[]
  /** Whether Tab comes back to the entry that had the focus last, as where several can be chosen. */
  readonly remembers?: (() => boolean) | undefined
}

/**
 * While the focus is in the group, its entry is the stop, so that Tab leaves the group from there whatever is
 * chosen. From outside, Tab goes to the first chosen entry, else to the first one. Call it while the component
 * starts.
 */
export function tabStop({ entries, chosen, remembers }: Options): TabStop {
  let focused = $state<string>()
  // Removal need not fire blur. A later entry with the same value has not received the focus.
  $effect(() => {
    if (focused !== undefined && !entries().some((entry) => entry.value === focused && !entry.disabled))
      focused = undefined
  })
  const value = $derived.by(() => {
    const open = entries().filter((entry) => !entry.disabled)
    const now = open.find((entry) => entry.value === focused)
    return (now ?? open.find((entry) => chosen().includes(entry.value)) ?? open[0])?.value
  })
  return {
    get value() {
      return value
    },
    enter: (value) => void (focused = value),
    leave() {
      if (!remembers?.()) focused = undefined
    },
  }
}
