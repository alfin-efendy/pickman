<script lang="ts">
  // One radio of a Radio Group: its ring, with the dot in it when it is chosen, and its texts.
  import ChoiceRow from "../shared/choice-row.svelte"
  import { fade } from "../shared/fade"
  import type { Gliding } from "../shared/glide.svelte"
  import { pressable } from "../shared/press.svelte"
  import type { TabStop } from "../shared/tab-stop.svelte"
  import { radioGroupMotion, type RadioGroupItem } from "./look"

  type Props = {
    item: RadioGroupItem
    isChosen: boolean
    isInvalid: boolean
    /** The whole group is disabled. */
    isOff: boolean
    /** By the application, and not by a fieldset, of which the browser knows. */
    isBarred: boolean
    stop: TabStop
    glide: Gliding
    onChoose: () => void
    onKey: (event: KeyboardEvent) => void
  }

  let { item, isChosen, isInvalid, isOff, isBarred, stop, glide, onChoose, onKey }: Props = $props()

  const { ringScale, ringLine } = radioGroupMotion

  const value = $derived(item.value)
  /** From the ring in which the dot will rest. */
  const at = $derived(glide.from(value))

  const press = pressable({
    get disabled() {
      return isOff || item.disabled === true
    },
    keys: ["Space"],
    onPress: () => onChoose(),
    shrink: { variable: "--pm-radio-group-ring-scale", transition: ringScale.transition },
  })
</script>

<!-- Beside the ring, so that it does not shrink with it on its way. -->
{#snippet dot()}
  {#if isChosen}
    <span
      data-part="dot"
      class="pm-radio-group-dot dot"
      style:translate={at && `${at.left}px ${at.top}px`}
      style:scale={glide.first === 1 ? undefined : glide.first}
    ></span>
  {/if}
{/snippet}

<ChoiceRow
  name="pm-radio-group"
  part="ring"
  {press}
  {value}
  label={item.label}
  description={item.description}
  over={dot}
  fades={fade(ringLine.transition)}
  row={{
    "data-part": `item/${value}`,
    "data-entry": "item",
    class: "pm-radio-group-item",
    "data-choice-selected": isChosen || undefined,
    "data-state-error": isInvalid || undefined,
    "data-state-disabled": (item.disabled && !isOff) || undefined,
  }}
  control={{
    "data-part": `ring/${value}`,
    role: "radio",
    disabled: isBarred || item.disabled === true,
    tabindex: stop.value === value ? 0 : -1,
    "aria-checked": isChosen,
    onfocus: () => stop.enter(value),
    onblur: stop.leave,
    onkeydown: onKey,
  }}
  attach={(element) => glide.entry(value, element)}
/>

<style>
  @layer pickman {
    .dot {
      grid-area: 1 / 1;
      border-radius: var(--pm-radius-full);
      pointer-events: none;
    }
  }
</style>
