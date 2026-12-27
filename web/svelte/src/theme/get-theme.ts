// The theme as a component reads it. It stands in the context of Svelte and not in this module, so two
// pages that one server renders at the same time have two themes.

import { getContext, setContext } from "svelte"

import type { Mode } from "../behavior/accent"
import { defaultWords, type Words } from "../behavior/words"
import { colors, type Colors } from "../tokens/values"
import { report } from "./report"

/** The theme in force. What reads it on a page follows it. */
export type CurrentTheme = {
  /** `system` is resolved here. A server does not know the system, and says `light`. */
  readonly mode: Mode
  /** Whether what changes a position, a size or a scale jumps to its end. */
  readonly reduced: boolean
  /** The colours of `mode`, for what a stylesheet cannot reach, such as a canvas. */
  readonly colors: Colors
  readonly words: Words
}

const KEY = Symbol("pickman theme")

const ofTheKit: CurrentTheme = { mode: "light", reduced: false, colors: colors.light, words: defaultWords }

export const setTheme = (theme: CurrentTheme): CurrentTheme => setContext(KEY, theme)

/** The theme around this component. Call it while the component starts. */
export function getTheme(): CurrentTheme {
  const theme = getContext<CurrentTheme | undefined>(KEY)
  if (theme === undefined) report("getTheme()", "there is no <Theme> around this component.")
  return theme ?? ofTheKit
}
