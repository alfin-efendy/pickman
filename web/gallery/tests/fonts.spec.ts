// The two fonts as an application gets them: it takes @pickman/svelte/fonts.css and nothing else.

import { readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { expect, test } from "@playwright/test"
import type { Page } from "@playwright/test"

// Without it, Chromium on Linux moves the edges of each letter to a whole pixel, and with them its width:
// then one digit has 64 pixels and another 65. These tests are about the widths that stand in the files.
test.use({ launchOptions: { args: ["--font-render-hinting=none"] } })

const SITE = "http://pickman.test"
const css = fileURLToPath(import.meta.resolve("@pickman/svelte/fonts.css"))

/** A page with the stylesheet, on a site that has the folder of the stylesheet and nothing more. */
async function open(page: Page): Promise<string[]> {
  const asked: string[] = []
  await page.route("**/*", async (route) => {
    const path = new URL(route.request().url()).pathname
    if (path === "/") {
      const body = '<!doctype html><link rel="stylesheet" href="/fonts.css"><body></body>'
      return route.fulfill({ contentType: "text/html", body })
    }
    asked.push(path)
    const contentType = path.endsWith(".css") ? "text/css" : "font/woff2"
    return route.fulfill({ contentType, body: readFileSync(join(dirname(css), path)) })
  })
  await page.goto(`${SITE}/`)
  return asked
}

/** How wide a text is, once the font that the page declares for it is there. */
const width = (page: Page, text: string, style: { family: string; weight: number; numeric?: string }) =>
  page.evaluate(
    async ({ text, family, weight, numeric }) => {
      const faces = await document.fonts.load(`${weight} 100px "${family}"`, text)
      if (faces.length !== 1) throw new Error(`${faces.length} faces are declared for ${family} ${weight}`)
      const span = document.createElement("span")
      span.textContent = text
      span.style.cssText = `font: ${weight} 100px "${family}"; white-space: pre; position: absolute`
      span.style.fontVariantNumeric = numeric ?? "normal"
      document.body.append(span)
      return span.getBoundingClientRect().width
    },
    { text, ...style },
  )

test("fonts.css declares Inter and JetBrains Mono from files of the package", async ({ page }) => {
  const asked = await open(page)
  await width(page, "Settings", { family: "Inter", weight: 400 })
  await width(page, "Settings", { family: "JetBrains Mono", weight: 400 })
  expect(asked).toEqual(["/fonts.css", "/fonts/Inter.woff2", "/fonts/JetBrainsMono.woff2"])
})

test("Inter has another width in each of the weights 400, 500 and 600", async ({ page }) => {
  await open(page)
  const widths = []
  for (const weight of [400, 500, 600])
    widths.push(await width(page, "Settings", { family: "Inter", weight }))
  expect(new Set(widths).size, `the widths ${widths.join(", ")}`).toBe(3)
})

test("the ten digits of Inter have one width with tabular figures, in every weight", async ({ page }) => {
  await open(page)
  for (const weight of [400, 500, 600]) {
    const widths = []
    for (const digit of "0123456789")
      widths.push(await width(page, digit.repeat(10), { family: "Inter", weight, numeric: "tabular-nums" }))
    expect(new Set(widths).size, `${weight}: the widths ${widths.join(", ")}`).toBe(1)
  }
})
