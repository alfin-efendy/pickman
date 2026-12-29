// The entry that a key leads to in a group, past the disabled ones. The arrow keys go along the direction
// of the group, Home and End to its ends.

export type GroupOptions = {
  /** Which arrow keys lead on: those of a row, of a column, or all four. */
  direction: "row" | "column" | "both"
  /** Whether the arrow at one end leads to the other one. */
  loop: boolean
}

/** Whether a key goes on, back, or nowhere in a group of this direction. */
function wayOf(key: string, direction: GroupOptions["direction"]): 1 | -1 | undefined {
  if ((key === "ArrowRight" && direction !== "column") || (key === "ArrowDown" && direction !== "row"))
    return 1
  if ((key === "ArrowLeft" && direction !== "column") || (key === "ArrowUp" && direction !== "row")) return -1
  return undefined
}

/**
 * The entry that `key` leads to from the one that is active, or nothing. While none is active, an arrow key
 * leads to the end at which it begins.
 */
export function nextInGroup<Entry extends { readonly disabled?: boolean | undefined }>(
  entries: readonly Entry[],
  active: Entry | undefined,
  key: string,
  { direction, loop }: GroupOptions,
): Entry | undefined {
  const isOpen = (entry: Entry) => !entry.disabled
  if (key === "Home") return entries.find(isOpen)
  if (key === "End") return entries.findLast(isOpen)
  const way = wayOf(key, direction)
  if (way === undefined) return undefined
  const ahead = way === 1 ? [...entries] : entries.toReversed()
  const at = active === undefined ? -1 : ahead.indexOf(active)
  const ways = loop ? [...ahead.slice(at + 1), ...ahead.slice(0, at + 1)] : ahead.slice(at + 1)
  return ways.find(isOpen)
}
