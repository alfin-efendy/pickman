<script lang="ts">
  // A small panel beside its trigger. What all panels share stands in ../shared/panel.svelte.
  //
  // Until its scripts run, a page from a server has an open panel in its place, with two limits. An element of the
  // application that clips and also holds what is `fixed`, by a `transform` for one, cuts the panel off. And where the
  // page refuses style attributes (`style-src-attr`), the panel does not stand beside its trigger yet.
  import "./look.css"

  import { untrack } from "svelte"

  import { asWritten } from "../shared/as-written"
  import type { Contents as Found } from "../shared/content-scope"
  import Contents from "../shared/contents.svelte"
  import { firstInOrder } from "../shared/keep-focus"
  import Panel from "../shared/panel.svelte"
  import { placed } from "../shared/placed"
  import type { Props, Rest } from "../shared/rest"
  import { setTriggerScope } from "../shared/trigger-scope"
  import { report } from "../theme/report"
  import { popoverDefaults, popoverMotion, popoverNumbers, type PopoverOptions } from "./look"

  let {
    open = $bindable(popoverDefaults.open),
    onOpenChange,
    label,
    side = popoverDefaults.side,
    align = popoverDefaults.align,
    children,
    ...rest
  }: Props<PopoverOptions> = $props()

  const motion = {
    opacity: { opens: popoverMotion.panelOpacityWhenItOpens, closes: popoverMotion.panelOpacityWhenItCloses },
    scale: { opens: popoverMotion.panelScaleWhenItOpens, closes: popoverMotion.panelScaleWhenItCloses },
    away: { opens: popoverMotion.panelYWhenItOpens, closes: popoverMotion.panelYWhenItCloses },
  }

  const id = $props.id()
  const panel = `pm-popover-${id}`

  let found = $state.raw<Found>()
  let element = $state<HTMLElement>()
  /** The Button in the trigger. While the application puts another one in its place, there are two. */
  let controls = $state.raw<readonly HTMLElement[]>([])
  const control = $derived(controls.at(-1))
  let isByKey = $state<boolean>()

  const trigger = {
    anchor: `--${panel}`,
    get element() {
      return element
    },
    get control() {
      return control
    },
  }

  /** The user opens or closes it. */
  function change(value: boolean, byKey: boolean | undefined = undefined) {
    if (value === open) return
    isByKey = byKey
    open = value
    onOpenChange?.(value)
  }

  setTriggerScope({
    opens: "dialog",
    get isOpen() {
      return open
    },
    get panel() {
      return open ? panel : undefined
    },
    onPress: (byKey) => change(!open, byKey),
    onControl(control) {
      // The effect of a control calls this, and does not run again because of another control.
      const without = () => untrack(() => controls.filter((other) => other !== control))
      controls = [...without(), control]
      return () => void (controls = without())
    },
  })

  /** What the application opens later was not opened by the last key. */
  $effect(() => {
    if (!open) isByKey = undefined
  })

  // Without its trigger it stands beside nothing, and the application would not learn that it has closed.
  let hadControl = false
  $effect(() => {
    if (!control) {
      if (open && hadControl) change(false)
      return
    }
    hadControl = true
  })

  $effect(() => {
    const name = `Popover "${label}"`
    if (!found?.["trigger"]) report(name, "it has no <PopoverTrigger>, so it stands beside nothing.")
    else if (!hadControl)
      report(name, "nothing in its <PopoverTrigger> opens it. Put a Button of the kit there.")
  })
</script>

<div
  {...rest satisfies Rest<PopoverOptions>}
  class={["pm-popover", rest.class]}
  style:--pm-panel-edge="{popoverNumbers.edgeDistance}px"
  {@attach asWritten}
>
  <Contents owner="Popover" bind:found {children} />
  <div bind:this={element} data-part="trigger" class="pm-popover-trigger" style:anchor-name={trigger.anchor}>
    {@render found?.["trigger"]?.()}
  </div>
  <Panel
    id={panel}
    data-part="panel"
    class="pm-popover-panel"
    role="dialog"
    aria-label={label}
    {open}
    {trigger}
    {control}
    {isByKey}
    {motion}
    place={placed(trigger, side, align)}
    onClose={() => change(false)}
    firstFocus={(panel) => firstInOrder(panel) ?? panel}
    onTabOut={() => change(false)}
  >
    {@render found?.["content"]?.()}
  </Panel>
</div>

<style>
  @layer pickman {
    /* As large as the trigger, also where a parent stretches what stands in it, and never wider than that. */
    .pm-popover {
      display: inline-flex;
      flex: none;
      width: fit-content;
      max-width: 100%;
      height: fit-content;
      vertical-align: middle;
    }

    .pm-popover-trigger {
      display: flex;
      min-width: 0;
      max-width: 100%;
    }

    .pm-popover :global(.pm-popover-panel) {
      --pm-panel-offset: var(--pm-popover-panel-offset);
      --pm-panel-room: calc(
        min(var(--pm-popover-panel-max-width), var(--pm-panel-across)) - 2 * var(--pm-space-s16)
      );
    }
  }
</style>
