// Which sizes of a contract grow with the text of the user: those of an icon and of a Spinner with its
// ring. The user decided so on 2026-12-28. The number in the contract is the size at 100%. In egui
// everything grows, because the user sets a zoom factor there.

import { LENGTH_PROPERTIES, type Contract } from "../../contracts/types"

/** The parts that are an icon or a Spinner by their name: `icon`, `startIcon`, `spinner`, `chevron`. */
const DRAWN = /^(icon|spinner|chevron|check|.+Icon|.+Spinner)$/

/** What gives a part a box of its own. Such a part holds an icon, as a round Button does. */
const BOX = ["fill", "line", "radius", "text"] as const

/** Whether a length of a part grows with the text. */
export function growsWithText(contract: Contract, part: string, property: string): boolean {
  if (contract.name === "Spinner") return (LENGTH_PROPERTIES as readonly string[]).includes(property)
  const hasBox = BOX.some((one) => contract.parts[part]![one] !== undefined)
  return property === "size" && DRAWN.test(part) && !hasBox
}
