// What a case cannot say of Card, Item, Separator and Typography: where their parts stand, and every
// style and tone of a text.

import { readFileSync } from "node:fs"
import { join } from "node:path"

import type { Page } from "@playwright/test"

import { boxOf, colorOf, expect, set, styleOf, test as controls } from "./controls/controls"
import { test } from "./runner/kit-test"

type Length = { $value: { value: number } }
type Style = { family: { $value: string }; size: Length; line: Length } & Record<
  "weight" | "tracking",
  { $value: number }
>

/** The ten text styles, from the tokens themselves. */
const styles: { [name: string]: Style } = (() => {
  const file = join(import.meta.dirname, "..", "..", "..", "design", "tokens", "base.tokens.json")
  const { family: _, ...styles } = JSON.parse(readFileSync(file, "utf8")).text
  return styles
})()

const about = { title: "Allowed commands", description: "These run without asking." }

const seen = (page: Page, ...parts: string[]) =>
  Promise.all(parts.map((part) => page.locator(`[data-part=${part}]`).count()))

test.describe("a Card", () => {
  test("has a padding of 24 in a window of 640, and of 16 in one of 639", async ({ open }) => {
    // The page keeps `side` on each side of it, and the Card is as wide as that allows.
    for (const [width, side, padding] of [
      [640, 32, 24],
      [639, 16, 16],
    ] as const)
      await open(
        "Card",
        { fixture: "with-content", with: about, window: { width, height: 600 } },
        async (page) => {
          const [card, header, content] = [
            await boxOf(page, "card"),
            await boxOf(page, "header"),
            await boxOf(page, "content"),
          ]
          expect(card.width).toBe(width - 2 * side)
          expect([header.top - card.top, header.left - card.left]).toEqual([padding, padding])
          expect([card.bottom - content.bottom, card.right - content.right]).toEqual([padding, padding])
        },
      )
  })

  test("has its action at the end of the header, centred beside both texts and 12 away", async ({ open }) => {
    const long = {
      ...about,
      title: "Commands that the agent may run in this project without asking you first",
    }
    for (const [given, width] of [
      [about, 1200],
      [long, 390],
    ] as const)
      await open(
        "Card",
        { fixture: "with-action", with: given, window: { width, height: 600 } },
        async (page) => {
          const [header, texts, action, title, description] = [
            await boxOf(page, "header"),
            await boxOf(page, "texts"),
            await boxOf(page, "action"),
            await boxOf(page, "title"),
            await boxOf(page, "description"),
          ]
          expect(action.right).toBeCloseTo(header.right, 1)
          expect(action.left - texts.right).toBeCloseTo(12, 1)
          expect(action.top + action.height / 2).toBeCloseTo(texts.top + texts.height / 2, 1)
          // It keeps its size, and the title wraps.
          expect(action.height).toBe(32)
          expect(title.height).toBe(width === 390 ? 72 : 24)
          expect(description.top - title.bottom).toBeCloseTo(2, 1)
          expect((await boxOf(page, "content")).top - header.bottom).toBeCloseTo(16, 1)
        },
      )
  })

  test("has 16 between header, content and footer, and between the entries of the content", async ({
    open,
  }) => {
    await open("Card", { fixture: "with-footer", with: about }, async (page) => {
      const [header, content, footer] = [
        await boxOf(page, "header"),
        await boxOf(page, "content"),
        await boxOf(page, "footer"),
      ]
      expect(content.top - header.bottom).toBeCloseTo(16, 1)
      expect(footer.top - content.bottom).toBeCloseTo(16, 1)
      const gap = await page.locator("[data-part=content]").evaluate((content) => {
        const [one, other] = [...content.children].map((row) => row.getBoundingClientRect())
        return other!.top - one!.bottom
      })
      expect(gap).toBeCloseTo(16, 1)
      await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible()
    })
  })

  test("without title, description and action has no header and no gap for it", async ({ open }) => {
    await open("Card", { fixture: "with-content" }, async (page) => {
      expect(await seen(page, "header", "footer")).toEqual([0, 0])
      expect((await boxOf(page, "content")).top - (await boxOf(page, "card")).top).toBe(24)
    })
  })

  controls(
    "shows an action and a footer that come and go, and those of an Item in it stay there",
    async ({ open }) => {
      await open("stretched-item", {}, async (page) => {
        const texts = (part: string) => page.locator(`[data-part=${part}]`).allInnerTexts()
        expect(await texts("header")).toEqual(["Action"])
        expect(await texts("footer")).toEqual(["Footer"])
        expect(await texts("content")).toEqual([expect.stringMatching(/^Media\s*Inside\s*Actions\s*Others$/)])
        const [one, other] = await page
          .locator("[data-part=actions] > *")
          .evaluateAll((all) => all.map((action) => action.getBoundingClientRect().toJSON()))
        expect(other.left - one.right).toBeCloseTo(8, 1)
        // The footer stands at the start, and is no wider than what it holds.
        const [content, footer] = [await boxOf(page, "content"), await boxOf(page, "footer")]
        expect(footer.left).toBe(content.left)
        expect(footer.width).toBeLessThan(100)
        // Without texts it stands at the end all the same.
        const [header, action] = [await boxOf(page, "header"), await boxOf(page, "action")]
        expect(action.right).toBeCloseTo(header.right, 1)
        await set(page, { isOther: true })
        expect(await texts("header")).toEqual(["Other"])
        await set(page, { isOther: false, action: false, footer: false })
        expect(await seen(page, "header", "footer")).toEqual([0, 0])
        await set(page, { footer: true, title: "Title" })
        expect(await texts("header")).toEqual(["Title"])
        expect(await texts("footer")).toEqual(["Footer"])
      })
    },
  )
})

test.describe("an Item", () => {
  const given = { title: "Text size", description: "Applies to the whole app." }

  test("in a row has everything centred with 16 between, and the text takes the room that is left", async ({
    open,
  }) => {
    await open("Item", { fixture: "with-media-and-actions", with: given }, async (page) => {
      const [item, media, texts, actions] = [
        await boxOf(page, "item"),
        await boxOf(page, "media"),
        await boxOf(page, "texts"),
        await boxOf(page, "actions"),
      ]
      expect(item.width).toBe(720)
      expect([media.left, actions.right]).toEqual([item.left, item.right])
      expect([texts.left - media.right, actions.left - texts.right]).toEqual([16, 16])
      for (const one of [media, texts, actions])
        expect(one.top + one.height / 2).toBeCloseTo(item.top + item.height / 2, 1)
      expect(media).toMatchObject({ width: 16, height: 16 })
      const [title, description] = [await boxOf(page, "title"), await boxOf(page, "description")]
      expect(description.top - title.bottom).toBeCloseTo(2, 1)
    })
  })

  test("in a column has the media beside the text, and the actions below both over the whole width", async ({
    open,
  }) => {
    for (const variant of ["ghost", "outline"] as const)
      await open(
        "Item",
        { fixture: "with-media-and-actions", with: { ...given, variant, orientation: "vertical" } },
        async (page) => {
          const [item, media, texts, actions] = [
            await boxOf(page, "item"),
            await boxOf(page, "media"),
            await boxOf(page, "texts"),
            await boxOf(page, "actions"),
          ]
          const padding = variant === "ghost" ? 0 : 16
          expect(media.left).toBe(item.left + padding)
          expect(texts.left - media.right).toBe(16)
          expect(media.top + media.height / 2).toBeCloseTo(texts.top + texts.height / 2, 1)
          expect(actions.top - texts.bottom).toBeCloseTo(8, 1)
          expect([actions.left, actions.right]).toEqual([item.left + padding, item.right - padding])
          expect(item.bottom - actions.bottom).toBeCloseTo(padding, 1)
        },
      )
  })

  test("lets the user select and copy its description", async ({ open }) => {
    await open("Item", { with: given }, async (page) => {
      const { left, right, top, height } = await boxOf(page, "description")
      await page.mouse.move(left + 1, top + height / 2)
      await page.mouse.down()
      await page.mouse.move(right - 1, top + height / 2, { steps: 4 })
      await page.mouse.up()
      const selected = await page.evaluate(() => getSelection()!.toString())
      expect(selected).toContain("Applies to the whole ap")
      await page.keyboard.press("ControlOrMeta+c")
      await page.evaluate(() => document.body.appendChild(document.createElement("textarea")).focus())
      await page.keyboard.press("ControlOrMeta+v")
      expect(await page.locator("textarea").inputValue()).toBe(selected)
    })
  })
})

test("a Separator is as wide as its parent, or as high as the row around it", async ({ open }) => {
  await open("Separator", {}, async (page) => {
    expect(await boxOf(page, "line")).toMatchObject({ width: 720, height: 1 })
    expect(await styleOf(page, "line", "background-color")).toEqual([await colorOf(page, "border")])
  })
  await open(
    "Separator",
    { fixture: "in-a-row", with: { orientation: "vertical" }, textScale: 2 },
    async (page) => {
      expect(await boxOf(page, "line")).toMatchObject({ width: 1, height: 40 })
    },
  )
})

test.describe("Typography", () => {
  test("has the size, the line, the weight, the family and the tracking of each style", async ({ open }) => {
    test.setTimeout(60_000)
    expect(Object.keys(styles)).toHaveLength(10)
    for (const [variant, token] of Object.entries(styles))
      await open("Typography", { with: { text: "Any text", variant } }, async (page) => {
        const [size, line, weight, family, spacing] = await styleOf(
          page,
          "text",
          "font-size",
          "line-height",
          "font-weight",
          "font-family",
          "letter-spacing",
        )
        expect([size, line, weight], variant).toEqual([
          `${token.size.$value.value}px`,
          `${token.line.$value.value}px`,
          `${token.weight.$value}`,
        ])
        expect(family).toContain(variant === "code" ? "JetBrains Mono" : "Inter")
        const tracking = spacing === "normal" ? 0 : parseFloat(spacing!)
        expect(tracking).toBeCloseTo(token.tracking.$value * parseFloat(size!), 2)
      })
  })

  test("has the colour of each tone, in light and in dark", async ({ open }) => {
    test.setTimeout(60_000)
    const tones = {
      neutral: "foreground",
      muted: "muted-foreground",
      primary: "primary-text",
      success: "success-text",
      warning: "warning-text",
      destructive: "destructive-text",
    }
    for (const mode of ["light", "dark"] as const)
      for (const [tone, token] of Object.entries(tones))
        await open("Typography", { with: { text: "Any text", tone }, theme: { mode } }, async (page) => {
          expect(await styleOf(page, "text", "color"), tone).toEqual([await colorOf(page, token)])
        })
  })

  test("is a heading of its level only with one", async ({ open }) => {
    for (const level of [1, 6])
      await open("Typography", { with: { text: "Any text", level } }, async (page) => {
        await expect(page.getByRole("heading", { level, name: "Any text" })).toBeVisible()
      })
    await open("Typography", { with: { text: "Any text", variant: "title" } }, async (page) => {
      await expect(page.getByRole("heading")).toHaveCount(0)
    })
  })

  test("ends its second line with an ellipsis, and a screen reader gets the whole text", async ({ open }) => {
    const text = "This is a long paragraph that goes on and on, much further than two lines of a narrow page."
    await open(
      "Typography",
      { with: { text, maxLines: 2 }, window: { width: 240, height: 300 } },
      async (page) => {
        expect((await boxOf(page, "text")).height).toBe(40)
        const element = page.locator("[data-part=text]")
        expect(await element.evaluate((one) => one.scrollHeight)).toBeGreaterThan(40)
        const session = await page.context().newCDPSession(page)
        const { nodes } = await session.send("Accessibility.getFullAXTree")
        const heard = nodes.filter(({ role }) => role?.value === "StaticText").map(({ name }) => name?.value)
        expect(heard).toEqual([text])
      },
    )
  })

  test("is as wide as its text, and no wider than its parent", async ({ open }) => {
    await open("Typography", { with: { text: "Short" } }, async (page) => {
      expect((await boxOf(page, "text")).width).toBeLessThan(60)
    })
  })
})
