// What the sweeps ask of a page, once they have put it there: also of a page without JavaScript, whose
// own scripts do not run.

import { endMotion, faultsOfTexts, textsShown } from "./texts"

const sight = { endMotion, faultsOfTexts, textsShown }

Object.assign(window, { sight })

export type Sight = typeof sight
