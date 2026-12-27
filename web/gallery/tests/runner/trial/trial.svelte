<script lang="ts" module>
  /** What a test can do with the component. */
  export type Handle = {
    checked: boolean
    text: string
    readonly label: string | undefined
    /** Calls a function that the application has given, by the name of its event. */
    emit: (event: string, ...value: unknown[]) => void
  }
</script>

<script lang="ts">
  // The component of the runner's own tests. A test says in plain DOM what it does, as HTML or as the
  // text of a function that gets the element and a handle, so that each can have one fault.
  import { untrack } from "svelte"

  import { looping } from "../../../../svelte/src/theme/looping"

  type Props = {
    build?: string
    /** Runs a loop of the kit. */
    loops?: boolean
    checked?: boolean
    text?: string
    label?: string
    [event: `on${string}`]: ((...value: unknown[]) => void) | undefined
  }

  let {
    build = "",
    loops = false,
    checked = $bindable(false),
    text = $bindable(""),
    label,
    ...events
  }: Props = $props()

  const loop = looping([0, 1], 1000, [0, 0, 1, 1])

  const handle: Handle = {
    get checked() {
      return checked
    },
    set checked(value) {
      checked = value
    },
    get text() {
      return text
    },
    set text(value) {
      text = value
    },
    get label() {
      return label
    },
    emit: (event, ...value) => events[event as `on${string}`]?.(...value),
  }

  function start(root: HTMLElement): (() => void) | undefined {
    return untrack(() => {
      if (!build.includes("=>") || build.startsWith("<")) root.innerHTML = build
      else return new Function("root", "trial", `return (${build})(root, trial)`)(root, handle)
    })
  }
</script>

<div style="display: contents" {@attach start}></div>
{#if checked}<i data-part="row/checked">checked</i>{/if}
{#if loops}<i style:--at={loop.value}></i>{/if}
