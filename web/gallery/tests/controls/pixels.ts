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
