<script lang="ts">
  // An Input Group of an application, whose Buttons and whose Input it changes as it likes.
  import { Button } from "@pickman/svelte/button"
  import { Input } from "@pickman/svelte/input"
  import { InputGroup, InputGroupEndButtons, InputGroupStartButtons } from "@pickman/svelte/input-group"
  import type { ComponentProps } from "svelte"

  type OfAButton = Omit<ComponentProps<typeof Button>, "size" | "label"> & {
    label: string
    size?: "sm" | "iconSm"
  }
  type Props = Omit<ComponentProps<typeof InputGroup>, "children"> & {
    startButtons?: OfAButton[]
    endButtons?: OfAButton[]
    /** Whether each Button keeps its element while the list changes, as one with a key does. */
    keyed?: boolean
    /** Whether the application puts each Button and the Input into an element of its own. */
    wrapped?: boolean
    /** The options of the Input. Another number puts another Input in its place. */
    own?: ComponentProps<typeof Input>
    which?: number
    room?: string
    fieldsetDisabled?: boolean
    dir?: "ltr" | "rtl"
    onPress?: (what: string) => void
    onOther?: (what: string) => void
  }

  let {
    startButtons,
    endButtons,
    keyed = true,
    wrapped = false,
    own = {},
    which = 1,
    room = "320px",
    fieldsetDisabled = false,
    dir = "ltr",
    onPress,
    onOther,
    ...group
  }: Props = $props()

  const given = (button: OfAButton) => ({
    size: "sm" as const,
    ...button,
    "data-part": `button/${button.label}`,
    onPress: () => onPress?.(button.label),
  })
</script>

{#snippet drawn(button: OfAButton)}
  {#if wrapped}<div class="around"><Button {...given(button)} /></div>{:else}<Button
      {...given(button)}
    />{/if}
{/snippet}

{#snippet all(buttons: OfAButton[])}
  {#if keyed}
    {#each buttons as button (button.label)}{@render drawn(button)}{/each}
  {:else}
    {#each buttons as button}{@render drawn(button)}{/each}
  {/if}
{/snippet}

{#snippet input()}
  {#key which}
    <Input
      label="Daily limit"
      value="25.00"
      onfocus={() => onOther?.("focus")}
      onblur={() => onOther?.("blur")}
      {...own}
    />
  {/key}
{/snippet}

<fieldset {dir} disabled={fieldsetDisabled}>
  <button data-part="other" type="button">Before</button>
  <div data-part="room" style:width={room}>
    <InputGroup {...group}>
      {#if endButtons}<InputGroupEndButtons>{@render all(endButtons)}</InputGroupEndButtons>{/if}
      {#if wrapped}<div class="around">{@render input()}</div>{:else}{@render input()}{/if}
      {#if startButtons}<InputGroupStartButtons>{@render all(startButtons)}</InputGroupStartButtons>{/if}
    </InputGroup>
  </div>
  <!-- Safari passes by a button on Tab, unless it has a tabindex. -->
  <button type="button" tabindex="0">Behind</button>
</fieldset>

<style>
  fieldset {
    margin: 0;
    border: 0;
    padding: 0;
    min-width: 0;
  }

  .around {
    display: flex;
  }
</style>
