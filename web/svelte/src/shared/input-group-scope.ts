// What an Input Group and the Input in it tell each other. It stands in the context of Svelte.

import { getContext, setContext } from "svelte"

/** What the Input tells its group. What reads it on a page follows it. */
export type InputInGroup = {
  /** Whether it has the focus, however that came. */
  readonly isFocused: boolean
  /** Whether it has an error, of its own or from the Field around the group. */
  readonly isInvalid: boolean
  /** Whether it is disabled, by itself, by the Field around the group or by a `<fieldset>`. */
  readonly isOff: boolean
  /** Gives it the focus with a caret where that was last, never with a selection. Nothing while it is disabled. */
  focus(): void
}

export type InputGroupScope = {
  /** The ids of the texts of the group. They are announced with the Input, before that of a Field. */
  readonly description?: string | undefined
  /** The Input tells itself while it starts, also on a server. Gives what takes that back. */
  join(input: InputInGroup): () => void
}

const KEY = Symbol("pickman input group")

/**
 * `grouped-input.svelte` calls it for a group. A panel calls it with `undefined`: what stands in there is
 * no part of the group around its trigger.
 */
export const setInputGroupScope = (scope: InputGroupScope | undefined): void => void setContext(KEY, scope)

/** The Input Group around this Input, or nothing. Call it while the component starts. */
export const inputGroupScope = (): InputGroupScope | undefined => getContext<InputGroupScope | undefined>(KEY)
