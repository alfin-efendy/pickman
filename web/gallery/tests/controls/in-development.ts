// button.spec.ts loads this into an empty page, on the server of the gallery, where the kit is not built
// for production.

import { flushSync, mount } from "svelte"

import InDevelopment from "./in-development.svelte"

mount(InDevelopment, { target: document.body })
flushSync()
