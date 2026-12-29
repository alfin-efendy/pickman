// groups.spec.ts loads this into an empty page, on the server of the gallery, where the kit is not built
// for production.

import { flushSync, mount } from "svelte"

import GroupsInDevelopment from "./groups-in-development.svelte"

mount(GroupsInDevelopment, { target: document.body })
flushSync()
