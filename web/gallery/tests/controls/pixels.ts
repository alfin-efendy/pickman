// What is really drawn on a page, for what no computed style tells: which text is seen in which colour.

import type { Page } from "@playwright/test"

import { decode } from "../../../../tools/pictures/png"
import { colorOf, type Box } from "./controls"

type Rgb = [number, number, number]

/** The pixels of a box of the page. */
export async function pixelsOf(page: Page, { left, top, width, height }: Omit<Box, "right" | "bottom">) {
  const clip = {
    x: Math.floor(left),
    y: Math.floor(top),
    width: Math.ceil(left + width) - Math.floor(left),
    height: Math.ceil(top + height) - Math.floor(top),
  }
  const { width: across, height: down, data } = decode(await page.screenshot({ clip }))
  const all: { x: number; y: number; color: Rgb }[] = []
  for (let y = 0; y < down; y++)
    for (let x = 0; x < across; x++) {
      const at = (y * across + x) * 4
      all.push({ x: clip.x + x, y: clip.y + y, color: [data[at]!, data[at + 1]!, data[at + 2]!] })
    }
  return all
}

/** The colour of a token as three numbers. */
export async function rgbOf(page: Page, token: string): Promise<Rgb> {
  const [r, g, b] = (await colorOf(page, token)).match(/[\d.]+/g)!.map(Number)
  return [r!, g!, b!]
}

/** Whether two colours are the same but for rounding. */
export const isLike = (one: Rgb, other: Rgb, within = 6) =>
  one.every((channel, index) => Math.abs(channel - other[index]!) <= within)

/** Whether the focus line is there on every side of an entry, as far as the page shows it. */
export async function lineAround(page: Page, entry: Box) {
  const ring = await rgbOf(page, "ring")
  const out = 5
  const seen = await pixelsOf(page, {
    left: entry.left - out,
    top: entry.top - out,
    width: entry.width + 2 * out,
    height: entry.height + 2 * out,
  })
  const [across, down] = [(entry.left + entry.right) / 2, (entry.top + entry.bottom) / 2]
  const line = seen.filter(({ color }) => isLike(color, ring, 30))
  const near = (value: number, to: number) => Math.abs(value - to) <= 2
  return {
    above: line.some(({ x, y }) => near(x, across) && y < entry.top - 1),
    below: line.some(({ x, y }) => near(x, across) && y >= entry.bottom + 1),
    before: line.some(({ x, y }) => near(y, down) && x < entry.left - 1),
    behind: line.some(({ x, y }) => near(y, down) && x >= entry.right + 1),
  }
}
export const wholeLine = { above: true, below: true, before: true, behind: true }
