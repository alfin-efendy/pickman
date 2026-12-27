// What the pictures and the sweeps find in the gallery, without a list of pages anywhere.

import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { expect, test } from "@playwright/test"

import type { Gallery as Written } from "../../../../tools/contracts/types"
import { openAlone } from "./alone"
import { openGallery } from "./gallery"

const ROOT = join(import.meta.dirname, "..", "..", "..", "..")
const foldersIn = (path: string) => readdirSync(join(ROOT, path)).sort()

test("every folder of a page is found, and of a component every example that the web shows", async () => {
  const { examples } = await openGallery()
  const components = foldersIn("web/gallery/src/components")
  const pages = [...new Set(examples.map(({ page }) => page))]
  expect(pages.sort()).toEqual([...foldersIn("web/gallery/src/pages"), ...components].sort())
  for (const component of components) {
    const file = readFileSync(join(ROOT, "design", "gallery", `${component}.json`), "utf8")
    const [first, ...others] = (JSON.parse(file) as Written).examples.filter(
      ({ only }) => only?.includes("web") ?? true,
    )
    const { with: _, fixture: __, ...byHand } = first!
    const found = examples.filter(({ page }) => page === component)
    expect(found.map(({ example }) => example)).toEqual([byHand, ...others])
    expect(found.map(({ isByHand }) => isByHand)).toEqual([true, ...others.map(() => false)])
  }
})

test("the window of an example without a component holds all of it", async ({ browser }) => {
  const { examples } = await openGallery()
  const components = foldersIn("web/gallery/src/components")
  for (const exhibit of examples.filter(({ page }) => !components.includes(page))) {
    const hidden = await openAlone(browser, exhibit, {}, (page) =>
      page.evaluate(() => document.documentElement.scrollHeight - innerHeight),
    )
    expect.soft(hidden, `what the picture of ${exhibit.page}, ${exhibit.example.name} leaves out`).toBe(0)
  }
})
