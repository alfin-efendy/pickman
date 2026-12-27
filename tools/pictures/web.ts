// The pictures of the web gallery. Chromium draws each example alone, in the page of the cases:
// web/gallery/tests/sweeps/picture.ts says how.

import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { chromium } from "@playwright/test"

import { openGallery } from "../../web/gallery/tests/sweeps/gallery"
import { pictureOf, type Mode } from "../../web/gallery/tests/sweeps/picture"

const MODES: Mode[] = ["light", "dark"]

/**
 * Without it, Chromium on Linux moves the letters to whole pixels, and a text is neither as wide nor as
 * even as its font says.
 */
const LETTERS = "--font-render-hinting=none"

/** How many pictures are drawn side by side, each in a window of its own. */
const AT_ONCE = 4

/** Makes the pictures of these pages, or of every page when there are none. */
export async function make(pages: string[], folder: string, scale: number): Promise<void> {
  const { examples } = await openGallery()
  const asked = examples.filter(({ page }) => pages.length === 0 || pages.includes(page))
  const wanted = asked.flatMap((exhibit) => MODES.map((mode) => ({ exhibit, mode })))

  let broken = 0
  const browser = await chromium.launch({ args: [LETTERS] })
  const draw = async () => {
    for (let one = wanted.shift(); one; one = wanted.shift()) {
      const { exhibit, mode } = one
      const place = join(folder, exhibit.page)
      try {
        const picture = await pictureOf(browser, exhibit, { mode, scale })
        mkdirSync(place, { recursive: true })
        writeFileSync(join(place, `${exhibit.example.name}.${mode}.png`), picture)
      } catch (error) {
        // The others are made all the same, so that one run names every example that cannot be pictured.
        broken++
        const why = error instanceof Error ? error.message : String(error)
        console.error(`${exhibit.page}, ${exhibit.example.name}, ${mode}: ${why}`)
      }
    }
  }
  try {
    await Promise.all(Array.from({ length: AT_ONCE }, draw))
  } finally {
    await browser.close()
  }
  if (broken > 0) throw new Error(`${broken} pictures were not made`)
}
