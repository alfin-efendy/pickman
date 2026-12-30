// What a panel sets for the control that opens it, such as the Button in <PopoverTrigger>. It stands in the
// context of Svelte, and `pressable` reads it: so a Button knows nothing of the panels.

import { getContext, setContext } from "svelte"

export type TriggerScope = {
  /** What the control opens, as `aria-haspopup` has it. */
  readonly opens?: "dialog" | "menu" | "listbox" | undefined
  /** Whether that is open: the control is announced as expanded or collapsed. */
  readonly isOpen?: boolean | undefined
  /** The id of the panel, while it stands on the page. */
  readonly panel?: string | undefined
  /** The control is pressed. By a key, or by a screen reader, which presses without a pointer too. */
  readonly onPress?: ((isByKey: boolean) => void) | undefined
  /** The control stands on the page now. What it gives back says that it has gone. */
  readonly onControl?: ((control: HTMLElement) => () => void) | undefined
}

const KEY = Symbol("pickman trigger")

/**
 * For a panel, and for what stands in one: an empty scope there lets nothing of the trigger reach it. One
 * scope hides the one around it, so whoever wants both reads `triggerScope()` first and hands it on.
 */
export const setTriggerScope = (scope: TriggerScope): TriggerScope => setContext(KEY, scope)

/** What the panel around this control sets. Empty for one that opens nothing. Call it while it starts. */
export const triggerScope = (): TriggerScope => getContext<TriggerScope | undefined>(KEY) ?? {}
