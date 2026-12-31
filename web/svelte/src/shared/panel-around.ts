// The panel in which something stands. While that is on its way out it is still drawn, but nobody can use it any more and
// no screen reader finds it, so what stands in it says nothing by itself either.
//
//   const panel = panelAround()
//   const isHeard = () => panel?.isOpen ?? true

import { getContext, setContext } from "svelte"

const KEY = "pickman panel around"

export type PanelAround = {
  /** No as soon as it leaves, also because the panel around it does. */
  readonly isOpen: boolean
}

export const panelAround = <Panel extends PanelAround>(): Panel | undefined =>
  getContext<Panel | undefined>(KEY)

export const setPanelAround = (panel: PanelAround): void => void setContext(KEY, panel)
