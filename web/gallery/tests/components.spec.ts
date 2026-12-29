// The pages of the components, as a person opens them with `bun run gallery web spinner`.

import { readFileSync } from "node:fs"
import { join } from "node:path"

import type { Page } from "@playwright/test"

import type { Example, Gallery } from "../../../tools/contracts/types"
import { expect, startGallery, test } from "./gallery-server"

const examplesIn = (file: string): Example[] => {
  const path = join(import.meta.dirname, "..", "..", "..", "design", "gallery", `${file}.json`)
  return (JSON.parse(readFileSync(path, "utf8")) as Gallery).examples
}

/** What each example is called, and how what stands in it is announced and how wide it is. */
const seen = (page: Page) =>
  page.locator("[data-example]").evaluateAll((sections) =>
    sections.map((section) => {
      const shown = section.querySelector("[role=status]")
      return [
        section.querySelector("h2")?.textContent,
        shown?.getAttribute("aria-label"),
        shown?.getBoundingClientRect().width,
      ]
    }),
  )

/** Spinner as design/gallery/spinner.json has it. Its first example is written by hand. */
const SPINNERS = [
  ["medium", "Loading", 16],
  ["small", "Loading", 14],
  ["large", "Loading", 24],
  ["own-label", "Loading models", 16],
  // On its page it has the size of the page, and at 200% it is only pictured.
  ["large-text", "Loading", 16],
]

test("bun run gallery web spinner shows every example of its file under its name", async ({ page }) => {
  const { address, stop } = await startGallery("spinner")
  try {
    // A Spinner that has turned has another box.
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto(address.href)
    await expect(page.locator("h1")).toHaveText("Spinner")
    expect(await seen(page)).toEqual(SPINNERS)
    expect(examplesIn("spinner").map(({ name }) => name)).toEqual(SPINNERS.map(([name]) => name))
  } finally {
    stop()
  }
})

test("the page spinner can be read without JavaScript, and turns with it", async ({
  browser,
  page,
  gallery,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const plain = await context.newPage()
  await plain.goto(`${gallery}/spinner`)
  expect(await seen(plain)).toEqual(SPINNERS)
  await context.close()

  const turn = () =>
    page.locator("[data-example=large] [role=status]").evaluate((one) => (one as HTMLElement).style.transform)
  await page.goto(`${gallery}/spinner`)
  const before = await turn()
  await expect.poll(turn).not.toBe(before)
})

test("the list of all pages holds the page spinner", async ({ page, gallery }) => {
  await page.goto(gallery)
  await page.getByRole("link", { name: "Spinner" }).click()
  await expect(page.locator("h1")).toHaveText("Spinner")
})
