// The trials as a server renders them.

import { renderWith } from "../render"
import { find } from "./find"

export const render = renderWith(find)
