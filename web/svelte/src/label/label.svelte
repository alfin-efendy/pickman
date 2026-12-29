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

  /** What takes the name in the control with this id. That of Tabs stands around both the list and the panel. */
  function controlIn(root: Document | ShadowRoot, id: string): HTMLElement | null {
    const element = root.getElementById(id)
    return element?.matches(".pm-tabs") ? element.querySelector("[role=tablist]") : element
  }

  /** Whether a control has its text as its name now. Then a screen reader hears it there, and not here too. */
  let isHeardThere = $state(false)

  /**
   * The text of the Label is the name of its control, also of one with a label of its own. Either may come first,
   * and a control that changes takes off what it has not set itself, so the Label looks after it. A name that
   * the application or a Field has given stays.
   */
  const names: Attachment = (label) => {
    const [id, name] = [control, own]
    if (id === undefined) return
    const root = label.getRootNode() as Document | ShadowRoot
    const isGivenTo = (target: HTMLElement | null) => target?.getAttribute("aria-labelledby") === name
    let target: HTMLElement | null = null

    function takeBack() {
      if (isGivenTo(target)) target!.removeAttribute("aria-labelledby")
    }
    const changes = new MutationObserver(give)
    function give() {
      changes.disconnect()
      const now = controlIn(root, id!)
      if (now !== target) takeBack()
      target = now
      if (!target) {
        isHeardThere = false
        // Only a missing control can come from anywhere on the page.
        changes.observe(root, { subtree: true, childList: true, attributeFilter: ["id"] })
        return
      }
      // A hidden control, or plain text standing in its place, cannot speak for the Label.
      const canBeNamed =
        target.matches("button, input, textarea, select, a[href], [role]") &&
        !target.matches('[role="none"], [role="presentation"], [role="generic"]')
      if (!canBeNamed) takeBack()
      else if (!target.hasAttribute("aria-labelledby")) target.setAttribute("aria-labelledby", name)
      isHeardThere =
        isGivenTo(target) &&
        !target.closest('[inert], [aria-hidden="true"]') &&
        target.checkVisibility({ visibilityProperty: true })

      // Watch the control and the chain that holds it, not the contents of other controls.
      const attributeFilter = ["id", "hidden", "inert", "aria-hidden", "style", "class", "open"]
      changes.observe(target, {
        attributeFilter: [...attributeFilter, "aria-labelledby", "role", "type", "href"],
      })
      for (let at = target.parentNode; at; at = at.parentNode)
        changes.observe(at, { childList: true, attributeFilter })
    }

    give()
    return () => {
      changes.disconnect()
      takeBack()
      isHeardThere = false
    }
  }

  /**
   * The browser presses the control by itself, which is right for a Checkbox and a Switch, and gives the focus
   * to a field. Everything else only gets the focus: a group at its entry in the order of Tab, and a button
   * without being pressed.
   */
  const leads: Attachment<HTMLElement> = (element) => {
    const press = (event: MouseEvent) => {
      if (disabled) return event.preventDefault()
      const target =
        control === undefined ? null : controlIn(element.getRootNode() as Document | ShadowRoot, control)
      if (!target || target.matches("[role=checkbox], [role=switch], input, textarea, select")) return
      event.preventDefault()
      const isGroup = target.matches("[role=radiogroup], [role=group], [role=tablist]")
      const entry = isGroup ? target.querySelector<HTMLElement>("[tabindex='0']:enabled") : target
      entry?.focus(BY_PRESS)
    }
    element.addEventListener("click", press)
    return () => element.removeEventListener("click", press)
  }
</script>

<label
  data-part="text"
  {...rest satisfies Rest<LabelOptions>}
  id={own}
  class={["pm-label pm-label-text", rest.class]}
  for={control}
  data-state-disabled={disabled || undefined}
  aria-hidden={isHeardThere || rest["aria-hidden"]}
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
