// theme.spec.ts loads this into an empty page, on the server of the gallery.

import { flushSync, mount } from "svelte"

import Trial from "./theme-trial.svelte"

export const trial = mount(Trial, { target: document.body })
flushSync()
