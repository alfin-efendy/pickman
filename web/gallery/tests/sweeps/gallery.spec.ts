// What the pictures and the sweeps find in the gallery, without a list of pages anywhere.

import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import type { Gallery as Written } from "../../../../tools/contracts/types"
import { openAlone } from "./alone"
import { openGallery } from "./gallery"
import { missingWithoutScripts } from "./plain"
import { expect, test } from "./trial/trial"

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

test("alone in its window, an example is open or closed as its file says, the first one too", async ({
  browser,
}) => {
  test.setTimeout(120_000)
  const { examples } = await openGallery()
  const written = (page: string, name: string) => {
    const file = readFileSync(join(ROOT, "design", "gallery", `${page}.json`), "utf8")
    return (JSON.parse(file) as Written).examples.find((one) => one.name === name)!
  }
  const all = examples.filter(({ asked }) => Object.hasOwn(asked.contract.options, "open"))
  expect(all.some(({ isByHand }) => isByHand)).toBe(true)
  for (const exhibit of all) {
    const { page: name, example } = exhibit
    const isOpen = await openAlone(browser, exhibit, {}, (page) =>
      page.evaluate(() => document.querySelector(":popover-open, dialog[open]") !== null),
    )
    expect(isOpen, `${name}, ${example.name}`).toBe(written(name, example.name).with?.["open"] === true)
  }
})

test("a component gets what its page gives it, in the browser and on a server", async ({
  browser,
  trial,
  render,
}) => {
  const { asked, ...one } = trial({})
  const given = { ...one, asked: { ...asked, component: "given" } }
  const text = await openAlone(browser, given, {}, (page) => page.locator("body").innerText())
  expect(text.trim()).toBe("Given by its page")
  expect(await missingWithoutScripts(browser, given, render)).toEqual([])
})
