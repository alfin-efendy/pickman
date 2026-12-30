<script lang="ts">
  // Two panels of the shared base, neither inside the other, and with nothing of a Popover: they stand beside
  // nothing, take no focus and hear nothing of Tab. The one opens above the other or below it, by its kind.
  import { curves, durations } from "../../../svelte/src/tokens/values"
  import Panel from "../../../svelte/src/shared/panel.svelte"
  import type { PanelKind } from "../../../svelte/src/shared/panel-stack"

  type Props = {
    first?: boolean
    second?: boolean
    kind?: PanelKind
    onPress?: (value: unknown) => void
  }

  let { first = false, second = false, kind = "dialog", onPress }: Props = $props()

  const transition = { duration: durations.d120, curve: curves.out }
  const still = { opens: { from: 1, to: 1, transition }, closes: { to: 1, transition } }
  const motion = {
    opacity: { opens: { from: 0, to: 1, transition }, closes: { to: 0, transition } },
    scale: still,
    away: still,
  }
  const place = {
    box: { style: "position: fixed; inset: 100px; background: white" },
    growth: () => ({ x: 0, y: 1, origin: "50% 50%" }) as const,
  }
  const nothing = { anchor: "--nothing", element: undefined }
</script>

<Panel open={first} trigger={nothing} {motion} {place} onClose={(why) => onPress?.(`first ${why}`)}>
  <div data-part="control">First <button data-part="other">Inside</button></div>
</Panel>
<Panel open={second} {kind} trigger={nothing} {motion} {place} onClose={(why) => onPress?.(`second ${why}`)}>
  <div data-part="label">Second</div>
</Panel>
