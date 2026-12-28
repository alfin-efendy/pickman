// The page of the tests of the controls: every component of the kit, and the compositions beside this
// file, in which a control stands as it does in an application.

import type { Component } from "svelte"

import { kit } from "../../src/components"
import { openStage } from "../runner/page"
import Beside from "./beside.svelte"
import ByHand from "./by-hand.svelte"
import Cut from "./cut.svelte"
import DropZone from "./drop-zone.svelte"
import InAField from "./in-a-field.svelte"
import InAForm from "./in-a-form.svelte"
import InAFrame from "./in-a-frame.svelte"
import InAList from "./in-a-list.svelte"
import InRows from "./in-rows.svelte"
import InShadowRoots from "./in-shadow-roots.svelte"
import OwnIcons from "./own-icons.svelte"
import WithALabel from "./with-a-label.svelte"

const compositions: { [name: string]: Component<any> } = {
  beside: Beside,
  "by-hand": ByHand,
  cut: Cut,
  "drop-zone": DropZone,
  "in-a-field": InAField,
  "in-a-form": InAForm,
  "in-a-frame": InAFrame,
  "in-a-list": InAList,
  "in-rows": InRows,
  "in-shadow-roots": InShadowRoots,
  "own-icons": OwnIcons,
  "with-a-label": WithALabel,
}

openStage(({ component }) => compositions[component] ?? kit.get(component)?.component)
