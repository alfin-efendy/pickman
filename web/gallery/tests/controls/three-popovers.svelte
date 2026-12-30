<script lang="ts">
  // Three Popovers side by side whose panels cover each other. The application opens and closes them.
  import { Button } from "@pickman/svelte/button"
  import { Popover, PopoverContent, PopoverTrigger } from "@pickman/svelte/popover"
  import { untrack } from "svelte"

  const names = ["one", "two", "three"] as const
  type Name = (typeof names)[number]

  type Props = Partial<Record<Name, boolean>> & {
    /** Whether another Popover stands in the first one, and is open from the start. */
    isNested?: boolean
    /** The height of what stands in each panel. */
    height?: number
    onPress?: (value: string) => void
  }

  let { one = false, two = false, three = false, isNested = false, height = 60, onPress }: Props = $props()

  const given = $derived({ one, two, three })
  const open = $state(untrack(() => ({ ...given })))
  let innerOpen = $state(untrack(() => isNested))
  let before = untrack(() => given)
  $effect.pre(() => {
    for (const name of names) if (given[name] !== before[name]) open[name] = given[name]
    before = given
  })
</script>

<div id="all" style="position: absolute; top: 20px; left: 20px; display: flex; gap: 8px">
  {#each names as name (name)}
    <div data-use={name}>
      <Popover label={name} bind:open={open[name]} onOpenChange={(open) => onPress?.(`${name} ${open}`)}>
        <PopoverTrigger><Button data-part="control" label={name} /></PopoverTrigger>
        <PopoverContent>
          <div style="width: 280px; height: {height}px">
            <Button data-part="first" label="In {name}" size="sm" />
            {#if name === "one" && isNested}
              <div data-use="inner">
                <Popover
                  label="Inner"
                  bind:open={innerOpen}
                  onOpenChange={(open) => onPress?.(`inner ${open}`)}
                >
                  <PopoverTrigger><Button data-part="control" label="More" size="sm" /></PopoverTrigger>
                  <PopoverContent><Button data-part="first" label="In inner" size="sm" /></PopoverContent>
                </Popover>
              </div>
            {/if}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  {/each}
</div>
