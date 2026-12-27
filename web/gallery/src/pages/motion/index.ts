import type { Example } from "../../pages"
import Curves from "./curves.svelte"
import Springs from "./springs.svelte"

export default [
  { name: "springs", component: Springs, moves: true },
  { name: "curves", component: Curves, moves: true },
] satisfies Example[]
