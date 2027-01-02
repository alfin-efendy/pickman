<script lang="ts">
  // A Popover somewhere on a page, as an application has it. Its events tell when it opens and closes, and
  // which of the Buttons around it was pressed.
  import { Button } from "@pickman/svelte/button"
  import {
    Popover,
    PopoverContent,
    PopoverTrigger,
    type PopoverAlign,
    type PopoverSide,
  } from "@pickman/svelte/popover"
  import { untrack } from "svelte"

  type Props = {
    open?: boolean
    side?: PopoverSide
    align?: PopoverAlign
    /** Where the trigger stands, from the start of the page. */
    left?: number
    top?: number
    /** The size of what stands in the panel. */
    width?: number
    height?: number
    /** How long the page is. */
    page?: number
    inside?: "controls" | "text" | "popover"
    /** Whether the one inside is open from the start. */
    innerOpen?: boolean
    dir?: "ltr" | "rtl"
    /** Whether the trigger is there, is hidden, or has gone. */
    trigger?: "there" | "hidden" | "gone" | "another"
    /** Whether something can have the focus behind the Popover. */
    isLast?: boolean
    disabled?: boolean
    /** How far down in the panel its first control stands. */
    before?: number
    /** Whether the trigger is lower than the smallest press area. */
    isLow?: boolean
    /** An application that keeps it closed, whatever the user asks for. */
    refuses?: boolean
    /** The area around it scrolls, and not the page. */
    area?: number
    onPress?: (value: unknown) => void
    onOther?: (value: unknown) => void
  }

  let {
    open: given,
    side = "bottom",
    align = "start",
    left = 300,
    top = 200,
    width = 160,
    height = 60,
    page = 0,
    inside = "controls",
    innerOpen: innerGiven = false,
    dir = "ltr",
    trigger = "there",
    isLast = false,
    disabled = false,
    before: above = 0,
    isLow = false,
    refuses = false,
    area,
    onPress,
    onOther,
  }: Props = $props()

  let open = $state(untrack(() => given ?? false))
  /** Another option leaves open what the user has opened. */
  let before = untrack(() => given)
  $effect.pre(() => {
    if (given === before) return
    before = given
    open = given ?? false
  })
  let innerOpen = $state(untrack(() => innerGiven))
</script>

{#snippet popover()}
  <div class="place" style:inset-inline-start="{left}px" style:top="{top}px">
    <Popover
      bind:open={() => open, (value) => (open = value && !refuses)}
      label="Settings"
      {side}
      {align}
      onOpenChange={onPress}
    >
      <PopoverTrigger>
        {#if trigger === "another"}
          <Button data-part="control" label="Other settings" />
        {:else if trigger !== "gone"}
          <Button
            data-part="control"
            label="Settings"
            {disabled}
            style={trigger === "hidden" ? "display: none" : isLow ? "min-height: 0; height: 12px" : undefined}
          />
        {/if}
      </PopoverTrigger>
      <PopoverContent>
        <div data-part="content" style:width="{width}px" style:height="{height}px">
          {#if above > 0}<div style:height="{above}px"></div>{/if}
          {#if inside === "text"}
            Nothing to set.
          {:else}
            <Button data-part="first" label="First" size="sm" onPress={() => onOther?.("first")} />
          {/if}
          {#if inside === "controls"}
            <Button data-part="second" label="Second" size="sm" onPress={() => (open = false)} />
          {/if}
          {#if inside === "popover"}
            <div data-use="inner">
              <Popover
                bind:open={innerOpen}
                label="More"
                side="right"
                onOpenChange={(open) => onPress?.(`inner ${open}`)}
              >
                <PopoverTrigger><Button data-part="control" label="More" size="sm" /></PopoverTrigger>
                <PopoverContent><Button data-part="first" label="Inner" size="sm" /></PopoverContent>
              </Popover>
            </div>
          {/if}
        </div>
      </PopoverContent>
    </Popover>
  </div>
{/snippet}

<div {dir}>
  <Button data-part="other" label="Before" onPress={() => onOther?.("before")} />
  <!-- Safari passes by a button on Tab, unless it has a tabindex. -->
  <button data-part="plain" tabindex="0" onclick={() => onOther?.("plain")}>Plain</button>
  {#if area === undefined}
    {@render popover()}
  {:else}
    <div data-part="area" class="area" style:height="{area}px">
      {@render popover()}
      <div style:height="2000px"></div>
    </div>
  {/if}
  {#if !isLast}<Button data-part="after" label="After" onPress={() => onOther?.("after")} />{/if}
</div>
{#if page > 0}<div class="long" style:height="{page}px"></div>{/if}

<style>
  .place {
    position: absolute;
  }

  .area {
    position: relative;
    overflow: auto;
  }

  .long {
    position: absolute;
    top: 0;
    width: 1px;
  }
</style>
