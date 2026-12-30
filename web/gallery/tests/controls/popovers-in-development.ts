// popover.spec.ts loads this into an empty page, on the server of the gallery, where the kit is not built
// for production.

import { flushSync, mount } from "svelte"

import PopoversInDevelopment from "./popovers-in-development.svelte"

mount(PopoversInDevelopment, { target: document.body })
flushSync()
