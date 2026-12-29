import { curves, durations } from "../tokens/values"

type Timed = { readonly duration: number; readonly curve: readonly number[] }

/** How every colour of the kit fades that has no time of its own. */
const usual: Timed = { duration: durations.d160, curve: curves.standard }

/** The time and the curve of a CSS transition, such as `160ms cubic-bezier(0.4, 0, 0.2, 1)`. */
export const fade = ({ duration, curve }: Timed = usual): string =>
  `${duration}ms cubic-bezier(${curve.join(", ")})`
