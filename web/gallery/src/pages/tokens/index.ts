import type { Example } from "../../pages"
import Colors from "./colors.svelte"
import Icons from "./icons.svelte"
import Shadows from "./shadows.svelte"
import Signs from "./signs.svelte"
import Sizes from "./sizes.svelte"
import Text from "./text.svelte"

// Every token but the springs and the curves, which move on a page of their own, and every icon.
export default [
  // Longer than the window of other examples, and its picture shows all of it.
  { name: "colors", component: Colors, window: { width: 1200, height: 970 } },
  { name: "text", component: Text },
  { name: "signs", component: Signs },
  { name: "sizes", component: Sizes },
  { name: "shadows", component: Shadows },
  { name: "icons", component: Icons },
] satisfies Example[]
