import type { Example } from "../../pages"
import Colors from "./colors.svelte"
import Icons from "./icons.svelte"
import Shadows from "./shadows.svelte"
import Sizes from "./sizes.svelte"
import Text from "./text.svelte"

// Every token but the springs and the curves, which move on a page of their own, and every icon.
export default [
  { name: "colors", component: Colors },
  { name: "text", component: Text },
  { name: "sizes", component: Sizes },
  { name: "shadows", component: Shadows },
  { name: "icons", component: Icons },
] satisfies Example[]
