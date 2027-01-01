// The theme in a browser: on a page of the gallery, which a server has rendered, and in the small
// application of theme-trial.svelte, which changes it while it runs.

import type { Page } from "@playwright/test"

import { expect, test } from "./gallery-server"

type Trial = typeof import("./theme-trial")

const LIGHT = { page: "rgb(252, 252, 252)", text: "rgb(11, 11, 11)", fill: "rgb(23, 23, 23)" }
const DARK = { page: "rgb(21, 21, 21)", text: "rgb(242, 242, 242)", fill: "rgb(245, 245, 245)" }

const styleOf = (page: Page, selector: string, property: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element, property) => getComputedStyle(element).getPropertyValue(property), property)

/** An empty page with the trial in it. */
async function openTrial(page: Page, gallery: string) {
  await page.route("**/trial", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>trial</title><body></body>" }),
  )
  await page.goto(`${gallery}/trial`)
  const trial = await page.evaluateHandle(
    async (path) => ((await import(path)) as Trial).trial,
    "/tests/theme-trial.ts",
  )
  return {
    set: (change: Parameters<Trial["trial"]["set"]>[0]) =>
      trial.evaluate((trial, change) => trial.set(change), change),
    trial,
  }
}

for (const [scheme, colors] of [
  ["light", LIGHT],
  ["dark", DARK],
] as const) {
  test(`a page from a server is ${scheme} from the start, without JavaScript, when the system is`, async ({
    browser,
    gallery,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, colorScheme: scheme })
    const page = await context.newPage()
    const answer = await page.goto(`${gallery}/tokens`)
    expect(await styleOf(page, "body", "background-color")).toBe(colors.page)
    expect(await styleOf(page, "h1", "color")).toBe(colors.text)
    const head = (await answer!.text()).split("</head>")[0]
    expect(head).toContain("--pm-color-background:light-dark(")
    expect(head).toContain("--pm-motion-curve-out:")
    await context.close()
  })
}

test("two pages that one server renders at the same time have two themes", async ({ gallery, request }) => {
  const asked = Array.from({ length: 20 }, (_, index) =>
    index % 2 === 0
      ? { search: "mode=dark&accent=violet", scheme: "dark", fill: "#7c4dff" }
      : { search: "mode=light&accent=sky", scheme: "light", fill: "#0285f7" },
  )
  const pages = await Promise.all(
    asked.map(async ({ search }) => (await request.get(`${gallery}/tokens?${search}`)).text()),
  )
  const found = pages.map((html) => ({
    scheme: [...html.matchAll(/color-scheme:([a-z ]+)/g)].map((match) => match[1]),
    fill: [...html.matchAll(/--pm-color-primary-fill:([^;]+)/g)].map((match) => match[1]),
  }))
  expect(found).toEqual(asked.map(({ scheme, fill }) => ({ scheme: [scheme], fill: [fill] })))
})

test("a change of mode or accent is there one frame later, and no colour fades", async ({
  page,
  gallery,
}) => {
  await page.emulateMedia({ colorScheme: "light" })
  const { trial, set } = await openTrial(page, gallery)
  await set({ mode: "light" })
  expect(await styleOf(page, "#fading", "background-color")).toBe(LIGHT.fill)

  // Without a change of the theme the same element does fade, so there is something to hold back.
  const fading = await page.evaluate(async () => {
    const element = document.getElementById("fading") as HTMLElement
    element.style.backgroundColor = "red"
    const running = element.getAnimations().length
    element.style.backgroundColor = ""
    for (const animation of element.getAnimations()) animation.finish()
    return running
  })
  expect(fading).toBe(1)

  const after = (change: Parameters<Trial["trial"]["set"]>[0]) =>
    trial.evaluate(async (trial, change) => {
      trial.set(change)
      await new Promise((resolve) => requestAnimationFrame(resolve))
      const styles = ["fading", "inside"].map((id) =>
        getComputedStyle(document.getElementById(id) as HTMLElement),
      )
      return {
        fill: styles[0]!.backgroundColor,
        shadow: styles[0]!.boxShadow.replace(/\).*/, ")"),
        text: styles.map((style) => style.color),
        border: styles[0]!.borderTopColor,
        running: document.getAnimations().length,
      }
    }, change)
  const dark = { text: [DARK.text, DARK.text], border: DARK.text, running: 0 }
  expect(await after({ mode: "dark" })).toEqual({ fill: DARK.fill, shadow: DARK.fill, ...dark })
  expect(await after({ primary: "#00be6a" })).toEqual({
    fill: "rgb(0, 190, 106)",
    shadow: "rgb(0, 190, 106)",
    ...dark,
  })
})

test("an accent that is none leaves the last valid one on the page, and is reported once", async ({
  page,
  gallery,
}) => {
  const told: string[] = []
  page.on("console", (line) => line.type() === "warning" && told.push(line.text()))
  const { set } = await openTrial(page, gallery)
  await set({ primary: "#0285f7" })
  await set({ primary: "#0285f780" })
  await set({ primary: "blueish" })
  expect(await styleOf(page, "#fading", "background-color")).toBe("rgb(2, 133, 247)")
  expect(told).toHaveLength(1)
  expect(told[0]).toMatch(/^pickman: /)
})

test("a change of mode leaves alone what is on its way", async ({ page, gallery }) => {
  const { trial } = await openTrial(page, gallery)
  const left = await trial.evaluate(async (trial) => {
    const element = document.getElementById("travelling") as HTMLElement
    // Reading it makes the browser settle the style now, so that the change below has one to move from.
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    getComputedStyle(element).translate
    element.style.translate = "100px"
    trial.set({ mode: "dark" })
    await new Promise((resolve) => requestAnimationFrame(resolve))
    return document.getAnimations().map((animation) => (animation as CSSTransition).transitionProperty)
  })
  expect(left).toEqual(["translate"])
})

test("with mode system the page follows the system while it is open", async ({ page, gallery }) => {
  await page.emulateMedia({ colorScheme: "light" })
  await openTrial(page, gallery)
  await expect(page.locator("#mode")).toHaveText("light")
  await page.emulateMedia({ colorScheme: "dark" })
  await expect(page.locator("#mode")).toHaveText("dark")
  await expect(page.locator("#background")).toHaveText("#151515")
  expect(await styleOf(page, "#fading", "background-color")).toBe(DARK.fill)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
})

test("getTheme() gives what is in force", async ({ page, gallery }) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "no-preference" })
  const { trial, set } = await openTrial(page, gallery)
  const read = async () =>
    Object.fromEntries(
      await Promise.all(
        ["mode", "reduced", "background", "close"].map(async (id) => [
          id,
          await page.locator(`#${id}`).textContent(),
        ]),
      ),
    ) as Record<string, string>
  expect(await read()).toEqual({ mode: "light", reduced: "false", background: "#fcfcfc", close: "Close" })
  await set({ mode: "dark", motion: "reduced" })
  await trial.evaluate((trial) => trial.set({ words: { close: "Schließen" } as never }))
  expect(await read()).toEqual({ mode: "dark", reduced: "true", background: "#151515", close: "Schließen" })
  await set({ motion: "system" })
  expect((await read())["reduced"]).toBe("false")
  await page.emulateMedia({ reducedMotion: "reduce" })
  await expect(page.locator("#reduced")).toHaveText("true")
})

test("another family for sans reaches every text style of the token page but code", async ({
  page,
  gallery,
}) => {
  const { set } = await openTrial(page, gallery)
  const families = () =>
    page
      .locator("[data-text-style]")
      .evaluateAll((elements) =>
        elements.map((element) => [
          (element as HTMLElement).dataset["textStyle"] as string,
          getComputedStyle(element).fontFamily.split(",")[0]!.replaceAll('"', ""),
        ]),
      )
  const before = await families()
  expect(before).toHaveLength(10)
  expect(new Set(before.map(([, family]) => family))).toEqual(new Set(["Inter", "JetBrains Mono"]))
  await set({ fonts: { sans: "Verdana" } })
  expect(await families()).toEqual(
    before.map(([name]) => [name, name === "code" ? "JetBrains Mono" : "Verdana"]),
  )
})

test("text and controls follow a text size that the user has doubled", async ({ page, gallery }) => {
  await page.goto(`${gallery}/tokens`)
  const sizes = async () => ({
    body: parseFloat(await styleOf(page, "body", "font-size")),
    line: parseFloat(await styleOf(page, "body", "line-height")),
    control: parseFloat(await styleOf(page, "form label", "min-height")),
    space: parseFloat(await styleOf(page, "form label", "padding-left")),
  })
  const usual = await sizes()
  await page.addStyleTag({ content: ":root { font-size: 200% }" })
  expect(await sizes()).toEqual({
    body: usual.body * 2,
    line: usual.line * 2,
    control: usual.control * 2,
    space: usual.space,
  })
})

test("a value moves on the page, jumps when motion is reduced, and then nothing asks for a frame", async ({
  page,
  gallery,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" })
  const { trial, set } = await openTrial(page, gallery)
  const place = async () => Number(await page.locator("#place").textContent())
  /** The lowest and the highest value of the loop in a little more than one round. */
  const pulse = () =>
    page.evaluate(async () => {
      const seen: number[] = []
      for (const end = performance.now() + 500; performance.now() < end;) {
        await new Promise((resolve) => requestAnimationFrame(resolve))
        seen.push(Number(document.getElementById("pulse")!.textContent))
      }
      return { low: Math.min(...seen), high: Math.max(...seen) }
    })

  await trial.evaluate((trial) => trial.move(100))
  await expect.poll(place).toBeGreaterThan(0)
  await expect.poll(place).toBe(100)
  const moving = await pulse()
  expect(moving.low).toBeLessThan(0.4)
  expect(moving.high).toBeGreaterThan(0.6)

  await trial.evaluate((trial) => trial.move(0))
  await set({ motion: "reduced" })
  await expect.poll(place).toBe(0)
  await expect(page.locator("#pulse")).toHaveText("0.5")
  const frames = await page.evaluate(async () => {
    let asked = 0
    const ask = window.requestAnimationFrame
    window.requestAnimationFrame = (frame) => (asked++, ask(frame))
    await new Promise((resolve) => setTimeout(resolve, 200))
    window.requestAnimationFrame = ask
    return asked
  })
  expect(frames).toBe(0)

  await set({ motion: "system" })
  expect((await pulse()).high).toBeGreaterThan(0.6)
})
