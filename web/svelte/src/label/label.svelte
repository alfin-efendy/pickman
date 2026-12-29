<script lang="ts">
  import "./look.css"

  import type { Attachment } from "svelte/attachments"

  import type { Props, Rest } from "../shared/rest"
  import { labelDefaults, type LabelOptions } from "./look"

  let { id, text, control, disabled = labelDefaults.disabled, ...rest }: Props<LabelOptions> = $props()

  const uid = $props.id()
  const own = $derived(id ?? uid)

  /** Nobody has used a key, so the entry shows no focus line. */
  const BY_PRESS = { focusVisible: false } as FocusOptions

  let label: HTMLLabelElement

  function named(): HTMLElement | null {
    if (control === undefined) return null
    return (label.getRootNode() as Document | ShadowRoot).querySelector(`#${CSS.escape(control)}`)
  }

  /** The text of the Label is the name of its control, also of one with a label of its own. */
  const names: Attachment = () => {
    const [target, name] = [named(), own]
    if (!target || target.hasAttribute("aria-labelledby")) return
    target.setAttribute("aria-labelledby", name)
    return () => {
      if (target.getAttribute("aria-labelledby") === name) target.removeAttribute("aria-labelledby")
    }
  }

  /**
   * The browser presses the control by itself, which is right for a Checkbox and a Switch, and gives the focus
   * to a field. Everything else only gets the focus: a group at its entry in the order of Tab, which is the
   * chosen one, and a button without being pressed.
   */
  const leads: Attachment<HTMLElement> = (element) => {
    const press = (event: MouseEvent) => {
      const target = named()
      if (!target || target.matches("[role=checkbox], [role=switch], input, textarea, select")) return
      event.preventDefault()
      const isGroup = target.matches("[role=radiogroup], [role=group]")
      const entry = isGroup ? target.querySelector<HTMLElement>("[tabindex='0']:enabled") : target
      entry?.focus(BY_PRESS)
    }
    element.addEventListener("click", press)
    return () => element.removeEventListener("click", press)
  }
</script>

<label
  bind:this={label}
  data-part="text"
  {...rest satisfies Rest<LabelOptions>}
  id={own}
  class={["pm-label pm-label-text", rest.class]}
  for={control}
  data-state-disabled={disabled || undefined}
  {@attach names}
  {@attach leads}
>
  {text}
</label>

<style>
  @layer pickman {
    .pm-label {
      display: inline-block;
      max-width: 100%;
      overflow-wrap: break-word;
    }
  }
</style>
