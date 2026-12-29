// The entry that a key leads to in a group, skipping disabled ones. Arrows go along the direction
// of the group, Home and End go to its boundaries, and loop wraps around.

export type Entry = { disabled?: boolean; [other: string]: unknown }

type Options = { direction: "row" | "column" | "both"; loop: boolean }

/** Which way the key goes: 1 forward, −1 backward, or undefined for a key that is not of the group. */
function step(key: string, direction: Options["direction"]): -1 | 1 | undefined {
  const isRow = direction === "row" || direction === "both"
  const isColumn = direction === "column" || direction === "both"
  if ((key === "ArrowRight" && isRow) || (key === "ArrowDown" && isColumn)) return 1
  if ((key === "ArrowLeft" && isRow) || (key === "ArrowUp" && isColumn)) return -1
  return undefined
}

/** The index of the first enabled entry in the given direction from `from`, or undefined. */
function seek(entries: readonly Entry[], from: number, way: 1 | -1, loop: boolean): number | undefined {
  const n = entries.length
  let index = from
  for (let i = 0; i < n - 1; i++) {
    index += way
    // Without loop, stop at the boundary.
    if (!loop && (index < 0 || index >= n)) return undefined
    // With loop, wrap around.
    index = ((index % n) + n) % n
    if (!entries[index]!.disabled) return index
  }
  // With loop, the last candidate is `from` itself, but only if we went all the way around.
  if (loop) {
    index = (((index + way) % n) + n) % n
    if (!entries[index]!.disabled) return index
  }
  return undefined
}

/**
 * The index of the entry a key leads to, or undefined when the key does not move in this group or no
 * enabled entry can be reached. `active` is the index of the entry that has the focus now.
 */
export function nextInGroup<T extends Entry>(
  entries: readonly T[],
  active: number,
  key: string,
  options: Options,
): number | undefined {
  if (entries.length === 0 || active < 0 || active >= entries.length) return undefined

  if (key === "Home") {
    for (let i = 0; i < entries.length; i++) if (!entries[i]!.disabled) return i
    return undefined
  }
  if (key === "End") {
    for (let i = entries.length - 1; i >= 0; i--) if (!entries[i]!.disabled) return i
    return undefined
  }

  const way = step(key, options.direction)
  if (way === undefined) return undefined
  return seek(entries, active, way, options.loop)
}
