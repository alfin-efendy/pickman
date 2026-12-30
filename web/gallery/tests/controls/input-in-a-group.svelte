<script lang="ts">
  // What an Input Group does with TextFrame and with its scope, because the group itself comes later: one
  // frame around a text, an Input and a Button.
  import { Button } from "@pickman/svelte/button"
  import { Input } from "@pickman/svelte/input"
  import type { ComponentProps } from "svelte"

  import { inputMotion, inputNumbers } from "../../../svelte/src/input/look"
  import { setFieldScope } from "../../../svelte/src/shared/field-scope"
  import GroupedInput from "../../../svelte/src/shared/grouped-input.svelte"
  import type { InputInGroup } from "../../../svelte/src/shared/input-group-scope"
  import TextFrame from "../../../svelte/src/shared/text-frame.svelte"
  import BesideTheInput from "./beside-the-input.svelte"

  type Props = {
    /** Whether a Field around the group has an error, and whether it is disabled. */
    fieldError?: boolean
    fieldDisabled?: boolean
    /** Another number puts another Input in the place of this one. */
    which?: number
    /** The options of the Input. */
    own?: ComponentProps<typeof Input>
    onPress?: () => void
  }

  let { fieldError = false, fieldDisabled = false, which = 1, own = {}, onPress }: Props = $props()

  setFieldScope({
    get error() {
      return fieldError ? "the-error" : undefined
    },
    get disabled() {
      return fieldDisabled
    },
  })

  let input = $state.raw<InputInGroup>()

  /** A press on what is no control leaves the focus where it is, and then the Input gets it. */
  const leads = {
    onmousedown: (event: MouseEvent) => event.preventDefault(),
    onclick: () => input?.focus(),
  }
</script>

<TextFrame
  look="pm-input-control"
  motion={{ x: inputMotion.controlX, line: inputMotion.controlLine, ring: inputMotion.controlRing }}
  ownWidth={inputNumbers.ownWidth}
  padding="2 * var(--pm-space-s16)"
  isFocused={input?.isFocused}
  isInvalid={input?.isInvalid}
  source={input}
  isOff={input?.isOff}
>
  {#snippet children(frame)}
    <!-- It borrows the look of an Input. A group has its own. -->
    <div data-part="other" {...frame} class="group pm-input pm-input-control">
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <span id="in-front" data-part="label" {...leads}>$</span>
      <GroupedInput bind:input description="in-front">
        {#key which}
          <Input label="Daily limit" value="25.00" {...own} />
        {/key}
      </GroupedInput>
      <BesideTheInput isOff={input?.isOff ?? false}>
        <Button data-part="reset" size="sm" label="Reset" {onPress} />
      </BesideTheInput>
    </div>
  {/snippet}
</TextFrame>
<span id="the-error" hidden>Enter an amount.</span>

<style>
  .group {
    display: flex;
    align-items: center;
    gap: 8px;
  }
</style>
