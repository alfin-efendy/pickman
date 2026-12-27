<script lang="ts">
  import type { Snippet } from "svelte"
  import { MediaQuery } from "svelte/reactivity"

  import { defaultWords, type Words } from "../behavior/words"
  import { setTheme } from "./get-theme"
  import { settleColors } from "./settle-colors"
  import { accents, styleOfRoot, variables, type Fonts, type Primary } from "./variables"

  type Props = {
    /** Light, dark, or as the system has it. */
    mode?: "system" | "light" | "dark"
    /** The accent. Without it, the kit's own: near-black in light and near-white in dark. */
    primary?: Primary
    /** Reduced, or as the system has it. */
    motion?: "system" | "reduced"
    /** Every word that the kit itself shows or announces. */
    words?: Words
    fonts?: Fonts
    children?: Snippet
  }

  let { mode = "system", primary, motion = "system", words = defaultWords, fonts, children }: Props = $props()

  // A server knows neither of the two and says no to both.
  const systemIsDark = new MediaQuery("(prefers-color-scheme: dark)", false)
  const systemIsReduced = new MediaQuery("(prefers-reduced-motion: reduce)", false)

  const colorsFor = accents()
  const both = $derived(colorsFor(primary))
  const inForce = $derived(mode === "system" ? (systemIsDark.current ? "dark" : "light") : mode)
  const reduced = $derived(motion === "reduced" || systemIsReduced.current)

  setTheme({
    get mode() {
      return inForce
    },
    get reduced() {
      return reduced
    },
    get colors() {
      return both[inForce]
    },
    get words() {
      return words
    },
  })

  // Every colour that differs between the modes is one light-dark(), so a change of the mode writes
  // this line alone, and `system` needs no JavaScript.
  const scheme = $derived(styleOfRoot({ "color-scheme": mode === "system" ? "light dark" : mode }))
  const values = $derived(styleOfRoot(variables(both, fonts)))

  $effect(() => {
    void [both, inForce]
    settleColors()
  })
</script>

<svelte:head>
  {@html values}
  {@html scheme}
</svelte:head>

{@render children?.()}
