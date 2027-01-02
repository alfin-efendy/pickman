// The page of the tests of the controls: every component of the kit, and the compositions beside this
// file, in which a control stands as it does in an application.

import type { Component } from "svelte"

import { kit } from "../../src/components"
import { openStage } from "../runner/page"
import AField from "./a-field.svelte"
import AGroup from "./a-group.svelte"
import AHeldRow from "./a-held-row.svelte"
import AnInputGroup from "./an-input-group.svelte"
import APopover from "./a-popover.svelte"
import Announces from "./announces.svelte"
import Beside from "./beside.svelte"
import ByHand from "./by-hand.svelte"
import CheckedInAPopover from "./checked-in-a-popover.svelte"
import ChoicesInAForm from "./choices-in-a-form.svelte"
import Cut from "./cut.svelte"
import DropZone from "./drop-zone.svelte"
import FieldsInACard from "./fields-in-a-card.svelte"
import FieldsInAForm from "./fields-in-a-form.svelte"
import FieldsInAList from "./fields-in-a-list.svelte"
import IconInAPill from "./icon-in-a-pill.svelte"
import InAField from "./in-a-field.svelte"
import InAFieldset from "./in-a-fieldset.svelte"
import InAForm from "./in-a-form.svelte"
import InAFrame from "./in-a-frame.svelte"
import InAList from "./in-a-list.svelte"
import InAnotherTheme from "./in-another-theme.svelte"
import InANarrowRoom from "./in-a-narrow-room.svelte"
import InRows from "./in-rows.svelte"
import InShadowRoots from "./in-shadow-roots.svelte"
import InputInAGroup from "./input-in-a-group.svelte"
import Labels from "./labels.svelte"
import MovingEntries from "./moving-entries.svelte"
import OtherContents from "./other-contents.svelte"
import OwnedElsewhere from "./owned-elsewhere.svelte"
import OwnIcons from "./own-icons.svelte"
import PanelThatChanges from "./panel-that-changes.svelte"
import Panels from "./panels.svelte"
import PopoverInAField from "./popover-in-a-field.svelte"
import PopoverInAGroup from "./popover-in-a-group.svelte"
import PopoverInShadowRoots from "./popover-in-shadow-roots.svelte"
import PopoverOnItsOwn from "./popover-on-its-own.svelte"
import PopoverWithAField from "./popover-with-a-field.svelte"
import Rewritten from "./rewritten.svelte"
import Rooms from "./rooms.svelte"
import ShownLater from "./shown-later.svelte"
import ThreePopovers from "./three-popovers.svelte"
import TwoPanels from "./two-panels.svelte"
import StretchedItem from "./stretched-item.svelte"
import TextsInAForm from "./texts-in-a-form.svelte"
import WhileHeld from "./while-held.svelte"
import WithALabel from "./with-a-label.svelte"

// `any`, because each composition has properties of its own, and no one type takes them all.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const compositions: { [name: string]: Component<any> } = {
  "a-field": AField,
  "a-group": AGroup,
  "a-held-row": AHeldRow,
  "an-input-group": AnInputGroup,
  "a-popover": APopover,
  announces: Announces,
  beside: Beside,
  "by-hand": ByHand,
  "checked-in-a-popover": CheckedInAPopover,
  "choices-in-a-form": ChoicesInAForm,
  cut: Cut,
  "drop-zone": DropZone,
  "fields-in-a-card": FieldsInACard,
  "fields-in-a-form": FieldsInAForm,
  "fields-in-a-list": FieldsInAList,
  "icon-in-a-pill": IconInAPill,
  "in-a-field": InAField,
  "in-a-fieldset": InAFieldset,
  "in-a-form": InAForm,
  "in-a-frame": InAFrame,
  "in-a-list": InAList,
  "in-a-narrow-room": InANarrowRoom,
  "in-another-theme": InAnotherTheme,
  "in-rows": InRows,
  "in-shadow-roots": InShadowRoots,
  "input-in-a-group": InputInAGroup,
  labels: Labels,
  "moving-entries": MovingEntries,
  "other-contents": OtherContents,
  "own-icons": OwnIcons,
  "owned-elsewhere": OwnedElsewhere,
  "panel-that-changes": PanelThatChanges,
  panels: Panels,
  "popover-in-a-field": PopoverInAField,
  "popover-in-a-group": PopoverInAGroup,
  "popover-in-shadow-roots": PopoverInShadowRoots,
  "popover-on-its-own": PopoverOnItsOwn,
  "popover-with-a-field": PopoverWithAField,
  rewritten: Rewritten,
  rooms: Rooms,
  "shown-later": ShownLater,
  "stretched-item": StretchedItem,
  "texts-in-a-form": TextsInAForm,
  "three-popovers": ThreePopovers,
  "two-panels": TwoPanels,
  "while-held": WhileHeld,
  "with-a-label": WithALabel,
}

openStage(({ component }) => compositions[component] ?? kit.get(component)?.component)
