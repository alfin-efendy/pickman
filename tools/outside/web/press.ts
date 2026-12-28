// The test of this application. tools/outside/web.ts starts it in the copy outside the repository, on
// what `vite build` made there. Its name is no `*.test.ts`, so that `bun test` leaves it alone here.

import { afterAll, beforeAll, expect, test } from "bun:test"

import { chromium } from "@playwright/test"
import type { Browser } from "@playwright/test"
import { preview } from "vite"
import type { PreviewServer } from "vite"

let server: PreviewServer
let browser: Browser

beforeAll(async () => {
  server = await preview({ root: import.meta.dir, logLevel: "error", preview: { port: 0 } })
  browser = await chromium.launch()
}, 60_000)

afterAll(async () => {
  await browser?.close()
  await server?.close()
})

test("a press on the Button turns the Switch on", async () => {
  const page = await browser.newPage()
  const faults: string[] = []
  page.on("pageerror", (error) => faults.push(error.message))
  page.on("console", (said) => said.type() === "error" && faults.push(said.text()))
  await page.goto(server.resolvedUrls?.local[0] as string)

  const isOn = () => page.getByRole("switch", { name: "Notifications" }).getAttribute("aria-checked")
  const before = await isOn()
  await page.getByRole("button", { name: "Turn on" }).click()
  expect({ before, after: await isOn(), faults }).toEqual({ before: "false", after: "true", faults: [] })
}, 60_000)
