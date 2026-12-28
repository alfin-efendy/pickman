// What a Field sets for the control in it. It stands in the context of Svelte.

import { getContext, setContext } from "svelte"
import type { HTMLAttributes } from "svelte/elements"

/**
 * On the web a control names the elements that describe it, so the three texts are the ids of the
 * elements that show them.
 */
export type FieldScope = {
  /**
   * For a control without an `id` of its own, so that the label can name it in `for`. A Button does not
   * take it: the label would become its name, and a press on the label would press the Button.
   */
  readonly id?: string | undefined
  /** The name of a control. Checkbox, Switch, Toggle and Button keep their own. */
  readonly label?: string | undefined
  readonly description?: string | undefined
  /** It takes the place of the description and makes the control invalid. */
  readonly error?: string | undefined
  readonly required?: boolean | undefined
  /** The control is disabled then, but does not dim itself: the Field dims all that stands in it. */
  readonly disabled?: boolean | undefined
}

const KEY = Symbol("pickman field")

/**
 * For Field, and for whoever holds a second control beside the one of the Field, such as the Buttons of
 * an Input Group: that one gets a scope of its own, and not what is meant for the first.
 */
export const setFieldScope = (scope: FieldScope): FieldScope => setContext(KEY, scope)

/** What the Field around this component sets. Empty without one. Call it while the component starts. */
export const fieldScope = (): FieldScope => getContext<FieldScope | undefined>(KEY) ?? {}

type Described = Pick<HTMLAttributes<HTMLElement>, "aria-describedby" | "aria-invalid" | "aria-required">

/**
 * The attributes with which a control is announced with the rest of its Field, for the place behind
 * `{...rest}`. What the application describes the control with comes after the text of the Field.
 */
export function describedBy({ description, error, required }: FieldScope, rest: Described): Described {
  const texts = [error ?? description, rest["aria-describedby"]].filter(Boolean)
  return {
    "aria-describedby": texts.length > 0 ? texts.join(" ") : undefined,
    "aria-invalid": error === undefined ? rest["aria-invalid"] : true,
    "aria-required": required || rest["aria-required"],
  }
}
