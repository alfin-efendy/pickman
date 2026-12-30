// What a Field sets for the control in it, and what that tells its Field. It stands in the context of Svelte.

import { getContext, onDestroy, setContext } from "svelte"
import type { HTMLAttributes } from "svelte/elements"

/** What a control tells the Field around it. What reads it on a page follows it. */
export type ControlOfField = {
  /** An id of its own. */
  readonly id?: string | null | undefined
  /**
   * Whether the label of the Field names it in `for`, so that a press there leads to it without a script. Not
   * a group, which is no control of HTML, and neither a Button nor a Toggle, which it would press and rename.
   */
  readonly takesFor?: boolean
  /** Whether the label of the Field is its name. Nobody hears the label a second time then. */
  readonly takesLabel?: boolean
  /** A Radio Group, around which the parts of a Field stand further apart. */
  readonly isRadioGroup?: boolean
}

/**
 * On the web a control names the elements that describe it, so the three texts are the ids of the
 * elements that show them.
 */
export type FieldScope = {
  /** The control carries it as `data-field-control`, so that its Field finds it wherever it stands. */
  readonly key?: string | undefined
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
  /** The control tells itself while it starts, also on a server. Gives what takes that back. */
  readonly join?: ((control: ControlOfField) => () => void) | undefined
}

const KEY = Symbol("pickman field")

/**
 * For Field, and for whoever holds a second control beside the one of the Field, such as the Buttons of
 * an Input Group: that one gets a scope of its own, and not what is meant for the first.
 */
export const setFieldScope = (scope: FieldScope): FieldScope => setContext(KEY, scope)

/**
 * What the Field around this component sets. Empty without one. Call it while the component starts. A control
 * says what it is with `control`; what only asks, such as the frame of a text field, says nothing.
 */
export function fieldScope(control?: ControlOfField): FieldScope {
  const field = getContext<FieldScope | undefined>(KEY) ?? {}
  if (control && field.join) onDestroy(field.join(control))
  return field
}

type Described = Pick<HTMLAttributes<HTMLElement>, "aria-describedby" | "aria-invalid" | "aria-required">

/**
 * The attributes with which a control is announced with the rest of its Field, for the place behind
 * `{...rest}`. What the application describes the control with comes after the text of the Field.
 */
export function describedBy(
  { key, description, error, required }: FieldScope,
  rest: Described,
): Described & { "data-field-control": string | undefined } {
  const texts = [error ?? description, rest["aria-describedby"]].filter(Boolean)
  return {
    "data-field-control": key,
    "aria-describedby": texts.length > 0 ? texts.join(" ") : undefined,
    "aria-invalid": error === undefined ? rest["aria-invalid"] : true,
    "aria-required": required || rest["aria-required"],
  }
}

/** What names a control that takes the label of its Field: that one, and behind it what the application says. */
export const namedBy = (
  { label }: FieldScope,
  rest: Pick<HTMLAttributes<HTMLElement>, "aria-labelledby">,
): string | undefined => [label, rest["aria-labelledby"]].filter(Boolean).join(" ") || undefined
