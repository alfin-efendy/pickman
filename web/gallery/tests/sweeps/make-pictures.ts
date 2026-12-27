// Writes the pictures of the gallery, as tools/pictures/web.ts asks for them:
//   bun web/gallery/tests/sweeps/make-pictures.ts <folder> <scale> [page...]

import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { chromium } from "@playwright/test"

import { openGallery } from "./gallery"
import { pictureOf, type Mode } from "./picture"

const MODES: Mode[] = ["light", "dark"]

/** How many pictures are drawn side by side, each in a window of its own. */
const AT_ONCE = 4

/**
 * Without it, Chromium on Linux moves the letters to whole pixels, and a text is neither as wide nor as
 * even as its font says.
 */
const LETTERS = "--font-render-hinting=none"

const [folder, scale, ...pages] = process.argv.slice(2) as [string, string, ...string[]]

const { examples } = await openGallery()
const asked = examples.filter(({ page }) => pages.length === 0 || pages.includes(page))
const wanted = asked.flatMap((exhibit) => MODES.map((mode) => ({ exhibit, mode })))

let broken = 0
const browser = await chromium.launch({ args: [LETTERS] })

async function draw(): Promise<void> {
  for (let one = wanted.shift(); one; one = wanted.shift()) {
    const { exhibit, mode } = one
    const { page, example } = exhibit
    try {
      const picture = await pictureOf(browser, exhibit, { mode, scale: Number(scale) })
      mkdirSync(join(folder, page), { recursive: true })
      writeFileSync(join(folder, page, `${example.name}.${mode}.png`), picture)
    } catch (error) {
      // The others are made all the same, so that one run names every example that cannot be pictured.
      broken++
      const why = error instanceof Error ? error.message : String(error)
      console.error(`${page}, ${example.name}, ${mode} cannot be pictured: ${why}`)
    }
  }
}

try {
  await Promise.all(Array.from({ length: AT_ONCE }, draw))
} finally {
  await browser.close()
}
process.exit(broken > 0 ? 1 : 0)
