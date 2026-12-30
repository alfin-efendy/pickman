// What a component of the kit takes, and what it hands on to its outermost element:
//
//   let { label, variant = buttonDefaults.variant, ...rest }: Props<ButtonOptions> = $props()
//   <button {...rest satisfies Rest<ButtonOptions>}>
//
// An option that the component forgets stays in `rest`, and the second line then does not compile.

import type { HTMLAttributes, HTMLButtonAttributes } from "svelte/elements"

/** The attributes of any element. A component names those of its own element when it has more. */
type Common = HTMLAttributes<HTMLElement>

/** Those of a control with a `name`. `form` names a form elsewhere on the page, as for a control of HTML. */
export type InAForm = Common & Pick<HTMLButtonAttributes, "form">

/** The attributes that a component may hand on: those of HTML, and no option of its contract. */
export type Rest<Options, Attributes extends object = Common> = Omit<Attributes, keyof Options> & {
  [option in keyof Options]?: never
}

/** What a component takes: its options, and every attribute that is none of them. */
export type Props<Options, Attributes extends object = Common> = Options & Omit<Attributes, keyof Options>
