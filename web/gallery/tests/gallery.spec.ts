// The gallery as a person opens it, with `bun run gallery web`.

import { readFileSync } from "node:fs"
import { join } from "node:path"

import type { Page } from "@playwright/test"

import { expect, startGallery, test } from "./gallery-server"

const ROOT = join(import.meta.dirname, "..", "..", "..")

/** Every token by its name in CSS, from the stylesheet that the generator writes. */
const tokens = [
  ...readFileSync(join(ROOT, "web/svelte/src/tokens/tokens.css"), "utf8").matchAll(
    /^\s*(--pm-[a-z0-9-]+):/gm,
  ),
].map((match) => match[1] as string)

/** The springs and the curves stand on the page `motion`, all others on the page `tokens`. */
const moves = (token: string) => /^--pm-motion-(spring|curve)-/.test(token)

/** The tokens that no part of the page shows. A part may show several, such as those of one text style. */
async function missingOn(page: Page, expected: string[]): Promise<string[]> {
  const shown = await page
    .locator("[data-token]")
    .evaluateAll((elements) => elements.map((element) => (element as HTMLElement).dataset["token"] as string))
  return expected.filter((token) => !shown.some((part) => token === part || token.startsWith(`${part}-`)))
}

const examplesOf = (page: Page) =>
  page
    .locator("[data-example]")
    .evaluateAll((elements) => elements.map((element) => (element as HTMLElement).dataset["example"]))

const background = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor)

/** The name of what each of the three switches has chosen. */
const chosen = (page: Page) =>
  page
    .getByRole("group")
    .evaluateAll((groups) =>
      groups.map((group) => [
        group.querySelector("legend")?.textContent,
        group.querySelector(":checked")?.parentElement?.textContent?.trim(),
      ]),
    )

test("bun run gallery web tokens --mode dark --accent violet shows every token and icon so", async ({
  page,
}) => {
  const { address, stop } = await startGallery("tokens", "--mode", "dark", "--accent", "violet")
  try {
    const wrong: string[] = []
    page.on("pageerror", (error) => wrong.push(error.message))
    page.on("console", (line) => ["error", "warning"].includes(line.type()) && wrong.push(line.text()))
    await page.goto(address.href)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tokens")
    expect(await background(page)).toBe("rgb(21, 21, 21)")
    expect(await chosen(page)).toEqual([
      ["Mode", "Dark"],
      ["Reduced motion", "System"],
      ["Accent", "Violet"],
    ])
    expect(await examplesOf(page)).toEqual(["colors", "text", "signs", "sizes", "shadows", "icons"])
    const expected = tokens.filter((token) => !moves(token))
    expect(expected.length).toBeGreaterThan(100)
    expect(await missingOn(page, expected)).toEqual([])
    const fill = page.locator('[data-token="--pm-color-primary-fill"] .swatch')
    expect(await fill.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(
      "rgb(124, 77, 255)",
    )
    const icons = page.locator('[data-example="icons"] svg')
    await expect(icons).toHaveCount(14)
    expect(
      await icons.evaluateAll((all) =>
        all.every((icon) => {
          const { width, height } = (icon as SVGSVGElement).getBBox()
          return width + height > 0 && getComputedStyle(icon).stroke === getComputedStyle(document.body).color
        }),
      ),
    ).toBe(true)
    expect(wrong).toEqual([])
  } finally {
    stop()
  }
})

test("bun run gallery web motion shows the seven springs and the three curves in motion", async ({
  page,
}) => {
  // It starts a gallery and then watches for 5 s, on a machine that may have other builds to do.
  test.setTimeout(60_000)
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const { address, stop } = await startGallery("motion")
  try {
    await page.goto(address.href)
    expect((await chosen(page)).map(([name]) => name)).toEqual(["Mode", "Reduced motion", "Accent"])
    expect(await examplesOf(page)).toEqual(["springs", "curves"])
    expect(await missingOn(page, tokens.filter(moves))).toEqual([])
    const dots = (example: string) => page.locator(`[data-example="${example}"] .dot`)
    await expect(dots("springs")).toHaveCount(7)
    await expect(dots("curves")).toHaveCount(3)

    /** How far each dot goes in a time that is longer than one way of them all. */
    const ways = () =>
      page.locator(".dot").evaluateAll(async (dots) => {
        const seen = dots.map((dot) => [dot.getBoundingClientRect().x])
        for (const end = performance.now() + 2500; performance.now() < end;) {
          await new Promise((resolve) => requestAnimationFrame(resolve))
          dots.forEach((dot, index) => seen[index]!.push(dot.getBoundingClientRect().x))
        }
        return seen.map((places) => Math.max(...places) - Math.min(...places))
      })
    const line = (await page.locator(".line").first().boundingBox())!.width
    for (const way of await ways()) expect(way).toBeGreaterThan(line * 0.8)

    await page.getByRole("group", { name: "Reduced motion" }).getByText("On", { exact: true }).click()
    // Every dot is at its end within the next frames, and rests there.
    await page.waitForTimeout(100)
    for (const way of await ways()) expect(way).toBe(0)
  } finally {
    stop()
  }
})

test("without a name the gallery opens on the list of all pages", async ({ page }) => {
  const { address, stop } = await startGallery("--accent", "sky")
  try {
    await page.goto(address.href)
    expect(address.pathname).toBe("/")
    const list = page.getByRole("navigation", { name: "Pages" })
    await expect(list.getByRole("link").first()).toBeVisible()
    const [first, second, ...others] = await list.getByRole("link").allTextContents()
    expect([first, second]).toEqual(["Tokens", "Motion"])
    // The components follow, in the order of their names.
    expect(others).toEqual([...others].sort())
    await list.getByRole("link", { name: "Tokens" }).click()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Tokens")
    // What was chosen comes along, there and back.
    expect((await chosen(page))[2]).toEqual(["Accent", "Sky"])
    await page.getByRole("link", { name: "All pages" }).click()
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("pickman")
    expect((await chosen(page))[2]).toEqual(["Accent", "Sky"])
  } finally {
    stop()
  }
})

test("the switches change the whole page at once, by keyboard too, and the address keeps them", async ({
  page,
  gallery,
}) => {
  await page.emulateMedia({ colorScheme: "light" })
  await page.goto(`${gallery}/tokens`)
  await page.getByRole("group", { name: "Mode" }).getByText("Dark").click()
  expect(await background(page)).toBe("rgb(21, 21, 21)")
  await page.keyboard.press("Tab")
  await expect(page.getByRole("radio", { name: "System" }).nth(1)).toBeFocused()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("Tab")
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("ArrowRight")
  const all = [
    ["Mode", "Dark"],
    ["Reduced motion", "On"],
    ["Accent", "Violet"],
  ]
  expect(await chosen(page)).toEqual(all)
  await page.reload()
  expect(await chosen(page)).toEqual(all)
  expect(await background(page)).toBe("rgb(21, 21, 21)")
})

test("two galleries that run at the same time have an address each", async ({ request }) => {
  const both = await Promise.all([startGallery(), startGallery()])
  try {
    expect(new Set(both.map(({ address }) => address.host)).size).toBe(2)
    for (const { address } of both) expect((await request.get(address.href)).status()).toBe(200)
  } finally {
    for (const { stop } of both) stop()
  }
})

test("a page that does not exist is said to be missing, above the list", async ({ page, gallery }) => {
  const answer = await page.goto(`${gallery}/tokn`)
  expect(answer?.status()).toBe(404)
  await expect(page.getByText("There is no page called tokn.")).toBeVisible()
  await expect(page.getByRole("navigation", { name: "Pages" })).toBeVisible()
})

for (const path of ["/", "/tokens", "/motion"]) {
  test(`${path} is no wider than a narrow window, also with the text twice as large`, async ({
    page,
    gallery,
  }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    await page.emulateMedia({ reducedMotion: "no-preference" })
    await page.goto(gallery + path)
    /** What reaches out of the window, in a time in which the springs go from one end to the other. */
    const tooWide = () =>
      page.evaluate(async () => {
        const found = new Set<string>()
        for (const end = performance.now() + 1300; performance.now() < end;) {
          await new Promise((resolve) => requestAnimationFrame(resolve))
          for (const element of document.querySelectorAll("body *"))
            if (element.getBoundingClientRect().right > innerWidth + 0.5)
              found.add(element.className.toString())
        }
        return [...found]
      })
    expect(await tooWide()).toEqual([])
    await page.addStyleTag({ content: ":root { font-size: 200% }" })
    expect(await tooWide()).toEqual([])
  })
}

test("the live page starts with every panel closed, and each opens", async ({ page, gallery }) => {
  await page.goto(`${gallery}/popover`)
  const first = page.locator("[data-example=bottom]")
  const second = page.locator("[data-example=top]")
  await expect(first.getByRole("button", { name: "Settings" })).toHaveAttribute("data-listens", "")
  await expect(page.locator("[data-example]")).toHaveCount(10)
  await expect(page.locator("[data-part=panel]")).toHaveCount(0)
  for (const example of [first, second]) {
    await example.getByRole("button", { name: "Settings" }).click()
    await expect(page.locator("[data-part=panel]")).toHaveCount(1)
    await expect(example.locator("[data-part=panel]")).toHaveCount(1)
  }
})

test("a Popover that nothing can open is told in development builds", async ({ page, gallery }) => {
  const told: string[] = []
  page.on("console", (line) => line.type() === "warning" && told.push(line.text()))
  await page.route("**/trial", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>trial</title><body></body>" }),
  )
  await page.goto(`${gallery}/trial`)
  await page.evaluate((path) => import(path), "/tests/controls/popovers-in-development.ts")
  await expect(page.getByRole("button")).toHaveCount(1)
  expect(told.sort()).toEqual([
    'pickman: Popover "A text": nothing in its <PopoverTrigger> opens it. Put a Button of the kit there.',
    'pickman: Popover "Alone": it has no <PopoverTrigger>, so it stands beside nothing.',
  ])
})
