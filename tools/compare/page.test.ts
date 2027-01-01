import { afterEach, describe, expect, test } from "bun:test"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"

import { ROOT } from "../check/sandbox"
import { SLOW } from "../check/slow"
import { readDesign, type Design } from "../contracts/read"
import type { Contract, Example, Gallery, Platform } from "../contracts/types"
import { growsWithText } from "../generate/look/grows"
import { readTokens } from "../generate/tokens"
import { PLATFORMS } from "../pictures/compare"
import { decode, encode } from "../pictures/png"
import { contentOf, type Box } from "./content"
import { comparePage } from "./page"
import type { Made } from "./rows"

const folders: string[] = []
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

/** A folder with a space in its name, as the one of a checkout may have. */
function newFolder(): string {
  const made = mkdtempSync(join(tmpdir(), "pickman compare "))
  folders.push(made)
  return made
}

/** The picture of a window of 200 by 100 in scale 2, or of another, with one box in it, or empty without one. */
function trialPicture(box?: Box, [width, height] = [400, 200]) {
  const data = new Uint8Array(width * height * 4).fill(255)
  for (let y = 0; box && y < box.height; y++) {
    for (let x = 0; x < box.width; x++) data.set([200, 30, 30], ((box.y + y) * width + box.x + x) * 4)
  }
  return { width, height, data }
}
const BOX = encode(trialPicture({ x: 60, y: 40, width: 24, height: 12 }))

const NOTHING: Design = { contracts: [], galleries: new Map(), refusals: [] }

/** What trial platforms made: these pictures, by paths such as `web/trial/box.light.png`. */
function made(pictures: string[], rest: Partial<Made> = {}, content = BOX): Made {
  const folder = newFolder()
  for (const picture of pictures) {
    mkdirSync(dirname(join(folder, picture)), { recursive: true })
    writeFileSync(join(folder, picture), content)
  }
  return { folder, design: NOTHING, failures: {}, ...rest }
}

/** The pictures of an example, `trial/box`, on these platforms, in both modes. */
const both = (example: string, ...platforms: string[]) =>
  platforms.flatMap((platform) => ["light", "dark"].map((mode) => `${platform}/${example}.${mode}.png`))

/** A design with Button alone, on these platforms and with these examples. */
const buttonOn = (platforms: Contract["platforms"], examples: Example[]): Design => ({
  contracts: [{ name: "Button", platforms } as Contract],
  galleries: new Map<string, Gallery>([["Button", { examples }]]),
  refusals: [],
})

type Row = { page: string; example: string; mode: string; places: string[] }

/**
 * The page as somebody reads it, from top to bottom: each row under the names of its page and its
 * example, with what stands in it from left to right as "<platform>: <picture or words>".
 */
function read(html: string) {
  const rows: Row[] = []
  let page = ""
  let example = ""
  let faults = ""
  let meant = ""
  const last = () => rows.at(-1) as Row
  const place = (what: string) => {
    const { places } = last()
    places[places.length - 1] += `: ${what}`
  }
  /** Hands on the whole text of an element, once it ends. */
  const whole = (then: (text: string) => void) => {
    let text = ""
    return {
      element(element: HTMLRewriterTypes.Element) {
        text = ""
        element.onEndTag(() => then(text.replace(/\s+/g, " ").trim()))
      },
      text(chunk: HTMLRewriterTypes.Text) {
        text += chunk.text
      },
    }
  }
  new HTMLRewriter()
    .on(
      "main h2",
      whole((name) => (page = name)),
    )
    .on(
      "main h3",
      whole((name) => (example = name)),
    )
    .on(".row", { element: () => void rows.push({ page, example, mode: "", places: [] }) })
    .on(
      ".row .mode",
      whole((mode) => (last().mode = mode)),
    )
    .on(
      ".row figcaption b",
      whole((name) => last().places.push(name)),
    )
    .on(".row img", { element: (image) => place(image.getAttribute("src") ?? "no picture") })
    .on(".row .missing", whole(place))
    .on(
      "#faults",
      whole((said) => (faults = said)),
    )
    .on(
      "header #meant",
      whole((said) => (meant = said)),
    )
    .transform(html)
  return { rows, faults, meant }
}

/** What stands in the rows of an example: the one in light and the one in dark. */
const placesOf = (html: string, page: string, example: string) =>
  read(html)
    .rows.filter((row) => row.page === page && row.example === example)
    .map(({ places }) => places)

/** The numbers that page.css reads from the style of each of these elements, from top to bottom. */
function numbersOf(html: string, elements: string): Record<string, number>[] {
  const all: Record<string, number>[] = []
  const element = (one: HTMLRewriterTypes.Element) => {
    const numbers = (one.getAttribute("style") ?? "").split(";").map((part) => part.split(":"))
    all.push(Object.fromEntries(numbers.map(([name = "", value]) => [name.trim(), Number(value)])))
  }
  new HTMLRewriter().on(elements, { element }).transform(html)
  return all
}

/** The three pictures of an example in one mode, as a row shows them. */
const threeOf = (example: string, mode: string) => [
  `Web: web/${example}.${mode}.png`,
  `Flutter: flutter/${example}.${mode}.png`,
  `egui: egui/${example}.${mode}.png`,
]

describe("the page of the three platforms", () => {
  test(
    "holds every example of spinner, tokens and motion in light and in dark, the three platforms in one row",
    () => {
      const spinner = JSON.parse(readFileSync(join(ROOT, "design/gallery/spinner.json"), "utf8")) as Gallery
      const examples = {
        tokens: ["colors", "icons", "shadows", "signs", "sizes", "text"],
        motion: ["curves", "springs"],
        spinner: spinner.examples.map(({ name }) => name),
      }
      // The accepted pictures are those of the real galleries, one for each example and mode.
      const folder = newFolder()
      for (const page of Object.keys(examples)) {
        for (const [platform, { accepted }] of Object.entries(PLATFORMS)) {
          cpSync(join(ROOT, accepted, page), join(folder, platform, page), { recursive: true })
        }
      }

      const { html, pages, faults } = comparePage({ folder, design: readDesign(), failures: {} })
      // Every other component that is built has its rows too, and here no pictures.
      const isMeant = (page: string) => Object.hasOwn(examples, page)
      const rows = read(html).rows.filter(({ page }) => isMeant(page))
      expect(pages.filter(isMeant)).toEqual(["tokens", "motion", "spinner"])
      expect(faults.filter((fault) => /tokens|motion|spinner/.test(fault))).toEqual([])
      expect(rows).toEqual(
        Object.entries(examples).flatMap(([page, names]) =>
          names.flatMap((example) =>
            ["light", "dark"].map((mode) => ({
              page,
              example,
              mode,
              places: threeOf(`${page}/${example}`, mode),
            })),
          ),
        ),
      )
      const shown = rows.flatMap(({ places }) => places.map((place) => place.split(": ")[1] as string))
      expect(shown.filter((picture) => !existsSync(join(folder, picture)))).toEqual([])
    },
    SLOW,
  )

  test("says of a page that the web alone has that the others are not built yet", () => {
    const { html, faults } = comparePage(made(both("trial/box", "web")))
    expect(placesOf(html, "trial", "box")).toEqual([
      ["Web: web/trial/box.light.png", "Flutter: Not built yet.", "egui: Not built yet."],
      ["Web: web/trial/box.dark.png", "Flutter: Not built yet.", "egui: Not built yet."],
    ])
    expect(faults).toEqual([])
  })

  test("says of an example for two platforms which two those are", () => {
    const design = buttonOn({ web: true, flutter: true, egui: true }, [
      { name: "medium" },
      { name: "to-a-page", only: ["web", "flutter"] },
    ])
    const pictures = [
      ...both("button/medium", "web", "flutter", "egui"),
      ...both("button/to-a-page", "web", "flutter"),
    ]
    const { html, faults } = comparePage(made(pictures, { design }))
    expect(placesOf(html, "button", "to-a-page")).toEqual(
      ["light", "dark"].map((mode) => [
        ...threeOf("button/to-a-page", mode).slice(0, 2),
        "egui: Only on the web and Flutter.",
      ]),
    )
    expect(faults).toEqual([])
  })

  test("says the reason of the contract where a component is not built or never comes", () => {
    const design = buttonOn({ web: true, flutter: "Not built yet.", egui: "A desktop has <menus> & keys." }, [
      { name: "medium" },
      { name: "to-a-page", only: ["web"] },
    ])
    const pictures = [...both("button/medium", "web"), ...both("button/to-a-page", "web")]
    const { html, faults } = comparePage(made(pictures, { design }))
    // The rewriter reads the source, in which a reason may be no tag.
    const never = "egui: A desktop has &lt;menus&gt; &amp; keys."
    expect(placesOf(html, "button", "medium")[0]?.slice(1)).toEqual(["Flutter: Not built yet.", never])
    expect(placesOf(html, "button", "to-a-page")[0]?.slice(1)).toEqual(["Flutter: Only on the web.", never])
    expect(faults).toEqual([])
  })

  test("pairs the examples by their names, also when a platform lacks one or shows another of its name", () => {
    const design = buttonOn({ web: true, flutter: true, egui: true }, [
      { name: "second" },
      { name: "first", only: ["web"] },
      { name: "third" },
      { name: "first", only: ["egui"] },
    ])
    const pictures = [
      ...both("button/first", "web", "egui"),
      ...both("button/second", "web", "flutter", "egui"),
      ...both("button/third", "web", "flutter", "egui"),
    ]
    const { html, faults } = comparePage(made(pictures, { design }))
    const light = read(html).rows.filter(({ mode }) => mode === "light")
    const [web, , egui] = threeOf("button/first", "light") as [string, string, string]
    expect(light.map(({ example, places }) => [example, places])).toEqual([
      ["second", threeOf("button/second", "light")],
      ["first", [web, "Flutter: Only on the web and egui.", egui]],
      ["third", threeOf("button/third", "light")],
    ])
    expect(faults).toEqual([])
  })

  test("names a platform whose tool is missing, at the top and at each of its places", () => {
    const design = buttonOn({ web: true, flutter: true, egui: "Not built yet." }, [{ name: "medium" }])
    const reason = "Flutter is not on the PATH. Install it."
    const failures = { flutter: { reason, said: ["looks for flutter", `error: ${reason}`] } }
    const pictures = [...both("button/medium", "web"), ...both("tokens/colors", "web", "egui")]
    const { html, faults } = comparePage(made(pictures, { design, failures }))
    const nothing = "Flutter: No picture, because Flutter broke down."
    const [web, , egui] = threeOf("tokens/colors", "light") as [string, string, string]
    expect(placesOf(html, "tokens", "colors")[0]).toEqual([web, nothing, egui])
    expect(placesOf(html, "button", "medium")[1]?.slice(1)).toEqual([nothing, "egui: Not built yet."])
    expect(faults).toEqual([`Flutter broke down: ${reason}`])
    expect(read(html).faults).toContain(`Flutter broke down: ${reason}`)
    expect(read(html).faults).toContain("looks for flutter")
  })

  test("takes a picture that a platform should have made and did not for a fault", () => {
    const design = buttonOn({ web: true, flutter: true, egui: true }, [{ name: "medium" }])
    const pictures = [
      ...both("button/medium", "web"),
      "egui/button/medium.light.png",
      ...both("trial/box", "web", "flutter"),
      "egui/trial/box.light.png",
    ]
    const { html, faults } = comparePage(made(pictures, { design }))
    const none = "No picture was made."
    expect(placesOf(html, "button", "medium").map((places) => places.slice(1))).toEqual([
      [`Flutter: ${none}`, "egui: egui/button/medium.light.png"],
      [`Flutter: ${none}`, `egui: ${none}`],
    ])
    expect(placesOf(html, "trial", "box")[1]?.[2]).toBe(`egui: ${none}`)
    expect(faults).toEqual([
      "Flutter made no picture of button, medium in light.",
      "Flutter made no picture of button, medium in dark.",
      "egui made no picture of button, medium in dark.",
      "egui made no picture of trial, box in dark.",
    ])
    for (const fault of faults) expect(read(html).faults).toContain(fault)
  })

  test("takes an example that a platform lost or calls by another name for a fault, on a page without a contract too", () => {
    const pictures = [
      ...both("tokens/colors", "web", "egui"),
      ...both("tokens/colours", "flutter"),
      ...both("tokens/shadows", "web", "flutter"),
    ]
    const { html, faults } = comparePage(made(pictures))
    const none = "No picture was made."
    const [web, flutter, egui] = threeOf("tokens/colors", "light") as [string, string, string]
    expect(placesOf(html, "tokens", "colors")[0]).toEqual([web, `Flutter: ${none}`, egui])
    expect(placesOf(html, "tokens", "colours")[0]).toEqual([
      `Web: ${none}`,
      flutter.replace("colors", "colours"),
      `egui: ${none}`,
    ])
    expect(placesOf(html, "tokens", "shadows")[1]?.[2]).toBe(`egui: ${none}`)
    expect(faults).toEqual([
      "Flutter made no picture of tokens, colors in light.",
      "Flutter made no picture of tokens, colors in dark.",
      "The web made no picture of tokens, colours in light.",
      "egui made no picture of tokens, colours in light.",
      "The web made no picture of tokens, colours in dark.",
      "egui made no picture of tokens, colours in dark.",
      "egui made no picture of tokens, shadows in light.",
      "egui made no picture of tokens, shadows in dark.",
    ])
    for (const fault of faults) expect(read(html).faults).toContain(fault)
  })

  test("takes a lost example for a fault where a platform draws a component that its contract does not name yet", () => {
    const design = buttonOn({ web: true, flutter: "Not built yet.", egui: "Not built yet." }, [
      { name: "medium" },
      { name: "small" },
    ])
    const pictures = [...both("button/medium", "web", "flutter"), ...both("button/small", "web")]
    const { html, faults } = comparePage(made(pictures, { design }))
    expect(placesOf(html, "button", "small")[0]?.slice(1)).toEqual([
      "Flutter: No picture was made.",
      "egui: Not built yet.",
    ])
    expect(faults).toEqual([
      "Flutter made no picture of button, small in light.",
      "Flutter made no picture of button, small in dark.",
    ])
  })

  test("names a component that no platform has built, and shows its examples only when it is asked for", () => {
    const nowhere = "Not built yet."
    const design = buttonOn({ web: nowhere, flutter: nowhere, egui: nowhere }, [{ name: "medium" }])
    const every = comparePage(made(both("trial/box", "web"), { design }))
    expect(every.pages).toEqual(["trial"])
    expect(every.html).toContain("No platform has built these yet: button.")

    const one = comparePage(made([], { design, asked: "button" }))
    expect(one.pages).toEqual(["button"])
    expect(placesOf(one.html, "button", "medium")[0]).toEqual([
      `Web: ${nowhere}`,
      `Flutter: ${nowhere}`,
      `egui: ${nowhere}`,
    ])
    expect([...every.faults, ...one.faults]).toEqual([])
  })

  test("holds one page alone when one is asked for, and none that nobody has", () => {
    const pictures = [...both("trial/box", "web"), ...both("other/box", "web")]
    expect(comparePage(made(pictures, { asked: "trial" })).pages).toEqual(["trial"])
    expect(comparePage(made(pictures, { asked: "nothing" })).pages).toEqual([])
  })

  test("says how large that is which a picture shows, and its window, in px of the window", () => {
    const { html } = comparePage(made(both("trial/box", "web")))
    expect(html).toContain("12 × 6")
    expect(html).toContain("200 × 100")
  })

  test("cuts each picture to what stands in it with 16 px around that, as far as its window goes", () => {
    const { folder, ...rest } = made(["web/trial/box.light.png", "egui/trial/box.light.png"])
    // It stands 50 from the left and 80 from the top, and reaches to the right and the lower edge.
    const wide = encode(trialPicture({ x: 100, y: 160, width: 300, height: 40 }))
    writeFileSync(join(folder, "egui/trial/box.light.png"), wide)
    const window = { "--window-width": 200, "--window-height": 100 }
    expect(numbersOf(comparePage({ folder, ...rest }).html, ".picture")).toEqual([
      // The box of 12 by 6 stands 30 from the left and 20 from the top.
      { "--cut-x": 14, "--cut-y": 4, "--cut-width": 44, "--cut-height": 38, ...window },
      { "--cut-x": 34, "--cut-y": 64, "--cut-width": 166, "--cut-height": 36, ...window },
    ])
  })

  test("gives all pictures of an example one scale, by the widest cut and the widest window among them", () => {
    const names = ["web", "flutter", "egui"]
    const { folder, ...rest } = made([...both("trial/box", ...names), ...both("trial/other", ...names)])
    const small = { x: 60, y: 40, width: 24, height: 12 }
    const others = {
      "flutter/trial/box.dark.png": trialPicture({ x: 100, y: 160, width: 300, height: 40 }),
      "egui/trial/box.light.png": trialPicture(small, [480, 200]),
    }
    for (const [path, picture] of Object.entries(others)) writeFileSync(join(folder, path), encode(picture))
    const { html } = comparePage({ folder, ...rest })
    expect(numbersOf(html, "article > .rows")).toEqual([
      { "--widest-cut": 166, "--widest-window": 240 },
      { "--widest-cut": 44, "--widest-window": 200 },
    ])
    // Both rows of an example stand in that one element, and so all its pictures do.
    expect(numbersOf(html, "article > .rows > .row .picture")).toHaveLength(12)
  })

  test("says at the top what differs on purpose, with the windows in which most examples are drawn", () => {
    const { folder, ...rest } = made([
      ...both("trial/box", "web", "egui"),
      ...both("trial/other", "web", "egui"),
      "flutter/trial/box.light.png",
    ])
    // Flutter draws in a window of 80 by 160, and one example has a window of its own there too.
    const narrow = encode(trialPicture({ x: 60, y: 40, width: 24, height: 12 }, [160, 320]))
    for (const picture of ["box.dark", "other.light", "other.dark"]) {
      writeFileSync(join(folder, `flutter/trial/${picture}.png`), narrow)
    }
    const { meant } = read(comparePage({ folder, ...rest }).html)
    expect(meant).toContain(
      "Most windows are 200 × 100 for the web, 80 × 160 for Flutter, 200 × 100 for egui, so whatever fills the width is narrower in a narrower window.",
    )
  })

  test("excuses another height only for a control with one for touch, not for a Switch", () => {
    const { meant } = read(comparePage(made([])).html)
    expect(meant).toContain(
      "With a text of 100%, Switch has one size on all three, and a control such as Button is higher in Flutter, because a finger needs more room: 48 px instead of 40 at the medium size.",
    )
    // What it says of these two is so in their contracts.
    const { contracts } = readDesign()
    const partsOf = (name: string) => contracts.find((one) => one.name === name)?.parts
    expect(JSON.stringify(partsOf("Button")?.control?.height)).toContain(
      '"md":{"device":{"pointer":"{control.pointer.md}","touch":"{control.touch.md}"}}',
    )
    expect(partsOf("Switch")?.track?.height).toBe(28)
  })

  test("says what is so in the examples with a text of 200%, where Flutter is the lower one", () => {
    const { meant } = read(comparePage(made([])).html)
    expect(meant).toContain(
      "With a text of 200%, as in large-text, Button is lower in Flutter: the web and egui double its height to 80, and Flutter keeps 48, in which the larger text still fits. With a label it is also wider in egui, which doubles the gaps and lines too.",
    )
    const { examples } = readDesign().galleries.get("Button")!
    expect(examples.find(({ name }) => name === "large-text")).toMatchObject({ textScale: 2 })
  })

  test("says that at 200% egui alone doubles a Switch, the box of a Checkbox and the ring of a Radio Group", () => {
    const { meant } = read(comparePage(made([])).html)
    expect(meant).toContain(
      "For such a text, egui zooms in on everything, so a Switch, the box of a Checkbox and the ring of a Radio Group double too. The web and Flutter keep these three as large as at 100%.",
    )
    const { contracts, galleries } = readDesign()
    const contractOf = (name: string) => contracts.find((one) => one.name === name)!
    for (const [name, part, size] of [
      ["Switch", "track", { width: 48, height: 28 }],
      ["Switch", "thumb", { size: 20 }],
      ["Checkbox", "square", { width: 20, height: 20 }],
      ["RadioGroup", "ring", { width: 20, height: 20 }],
    ] as const) {
      const contract = contractOf(name)
      expect(contract.parts[part], name).toMatchObject(size)
      for (const property of Object.keys(size)) expect(growsWithText(contract, part, property)).toBe(false)
    }
    // A Switch has no such example of its own. It stands in those of Card and Item.
    for (const name of ["Checkbox", "RadioGroup", "Card", "Item"]) {
      const example = galleries.get(name)!.examples.find((one) => one.name === "large-text")
      expect(example, name).toMatchObject({ textScale: 2 })
      expect(example?.only).toBeUndefined()
      const uses = Object.values(contractOf(name).fixtures?.[example?.fixture ?? ""]?.uses ?? {})
      expect(uses.includes("Switch"), name).toBe(name === "Card" || name === "Item")
    }
  })

  test("says that a window is narrow for egui at 200%, and what that makes of a Card, an Item and Tabs", () => {
    const { meant } = read(comparePage(made([])).html)
    expect(meant).toContain(
      "Zoomed in, a window of 1200 counts as 600, and less than 640 is narrow. So in egui the padding of a Card and the gap above the panel of Tabs are 32, twice the 16 of a narrow window, and the web keeps its 24. At 200%, a Card, an Item and every text field are also wider in egui than the 720 of the web, because the column around them grows too. A Textarea is higher as well, 128 instead of 104, because egui doubles its padding.",
    )
    // The 16 and the 24 are so in the contracts, and half of 1200 is on the other side of the 640.
    const { contracts, galleries } = readDesign()
    const contractOf = (name: string) => contracts.find((one) => one.name === name)!
    const { paddingX, paddingY } = contractOf("Card").parts.card!
    for (const padding of [paddingX, paddingY]) {
      const window = { compact: "{space.s16}", wide: "{space.s24}" }
      expect(padding).toMatchObject({ device: { pointer: { window } } })
    }
    expect(contractOf("Tabs").differences?.flutter?.join(" ")).toContain(
      "The other two platforms have 16 only in a window below `compact`, and 24 in a wider one.",
    )
    const compact = Number(readTokens().get("breakpoint.compact")?.light)
    expect(1200).toBeGreaterThanOrEqual(compact)
    expect(1200 / 2).toBeLessThan(compact)

    // The windows and the widths are so in the accepted pictures.
    const pictureOf = (platform: "web" | "egui", name: string) => {
      const page = name.replace(/(?<=[a-z])(?=[A-Z])/g, "-").toLowerCase()
      return decode(readFileSync(join(ROOT, PLATFORMS[platform].accepted, page, "large-text.light.png")))
    }
    for (const name of ["Card", "Item", "Tabs", "Input", "Textarea", "InputGroup", "Field"]) {
      const example = galleries.get(name)!.examples.find((one) => one.name === "large-text")
      expect(example, name).toMatchObject({ textScale: 2 })
      const [web, egui] = [pictureOf("web", name), pictureOf("egui", name)]
      expect([web.width, egui.width], name).toEqual([1200, 1200])
      if (name === "Tabs") continue
      expect(contentOf(web)?.width, name).toBe(720)
      expect(contentOf(egui)?.width, name).toBeGreaterThan(720)
      if (name === "Textarea") expect([web, egui].map((one) => contentOf(one)?.height)).toEqual([104, 128])
    }
  })

  test("says where a line breaks and a cut text ends, with examples of all three platforms", () => {
    const { meant } = read(comparePage(made([])).html)
    expect(meant).toContain(
      "egui also counts the space behind a word, so a line can break one word earlier there, as in long-text of Checkbox and Item. Each platform decides by itself after which letter a cut text ends, as in max-lines of Typography and long-text of Badge.",
    )
    const { galleries } = readDesign()
    for (const [name, example, holds] of [
      ["Checkbox", "long-text", { with: { label: expect.any(String) } }],
      ["Item", "long-text", { with: { description: expect.any(String) } }],
      ["Typography", "max-lines", { with: { maxLines: expect.any(Number) } }],
      ["Badge", "long-text", { with: { label: expect.any(String) } }],
    ] as const) {
      const found = galleries.get(name)!.examples.find((one) => one.name === example)
      // In a narrow window of its own, which is the same on each platform, the text does not fit.
      expect(found, name).toMatchObject({ window: { width: expect.any(Number) }, ...holds })
      expect(found?.only).toBeUndefined()
    }
  })

  test("says that Flutter puts an example at the top of its window, where a panel has more room", () => {
    const { meant } = read(comparePage(made([])).html)
    expect(meant).toContain(
      "The web and egui put an example in the middle of its window and Flutter at the top, so there an open panel can have more room below it, as in higher-than-its-window of Popover.",
    )
    // So it is in the accepted pictures. Both examples have a window of one size on all three platforms.
    const topOf = (platform: Platform, page: string, example: string) =>
      contentOf(decode(readFileSync(join(ROOT, PLATFORMS[platform].accepted, page, `${example}.light.png`))))!
        .y
    for (const [page, example] of [
      ["popover", "higher-than-its-window"],
      ["input", "long-text"],
    ] as const) {
      const [web, flutter, egui] = (["web", "flutter", "egui"] as const).map((platform) =>
        topOf(platform, page, example),
      )
      expect(egui, page).toBe(web!)
      expect(flutter, page).toBeLessThan(web!)
    }
  })

  test("says that the pictures of egui alone show a caret", () => {
    const { meant } = read(comparePage(made([])).html)
    expect(meant).toContain(
      "A caret blinks, so the pictures of the web and of Flutter leave it out. Those of egui show it, as in focus of Input.",
    )
    // The caret is a column in the colour of the text, as high as no letter is.
    const highest = (platform: Platform, page: string, example: string) => {
      const file = join(ROOT, PLATFORMS[platform].accepted, page, `${example}.light.png`)
      const { width, height, data } = decode(readFileSync(file))
      const isDark = (x: number, y: number) => data[(y * width + x) * 4]! < 0x40
      return Math.max(
        ...Array.from({ length: width }, (_, x) => {
          let [run, most] = [0, 0]
          for (let y = 0; y < height; y++) most = Math.max(most, (run = isDark(x, y) ? run + 1 : 0))
          return most
        }),
      )
    }
    for (const [page, example] of [
      ["input", "focus"],
      ["textarea", "focus"],
      ["input-group", "focus"],
    ] as const) {
      expect(highest("egui", page, example), page).toBeGreaterThan(16)
      expect(highest("web", page, example), page).toBeLessThan(16)
      expect(highest("flutter", page, example), page).toBeLessThan(16)
    }
  })

  test("says that letters and small lengths differ a little, whatever the example", () => {
    const { meant } = read(comparePage(made([])).html)
    expect(meant).toContain(
      "Each platform smooths the edges of letters in its own way, so they look a little bolder or thinner. Up to 1 px of a size comes from rounding and soft edges. The size of an example with an open panel, as in Popover, holds its shadow too, which ends sooner or later on each platform.",
    )
    // On white the shadow of the web is not as wide as that of egui, although their panels are.
    const [web, egui] = (["web", "egui"] as const).map((platform) =>
      contentOf(
        decode(readFileSync(join(ROOT, PLATFORMS[platform].accepted, "popover", "bottom.light.png"))),
      ),
    )
    expect(egui!.width - web!.width).toBeGreaterThan(1)
  })

  test("lists no windows when all of them are alike or none is there", () => {
    for (const pictures of [both("trial/box", "web", "flutter", "egui"), []]) {
      const { meant } = read(comparePage(made(pictures)).html)
      expect(meant).toContain("higher in Flutter")
      expect(meant).not.toContain("Most windows")
    }
  })

  test("says so when nothing stands in a picture, and takes one that cannot be read for a fault", () => {
    const empty = comparePage(made(both("trial/box", "web"), {}, encode(trialPicture())))
    expect(empty.html).toContain("nothing stands in it")
    expect(empty.faults).toEqual([])

    const broken = comparePage(made(["egui/trial/box.light.png"], {}, Uint8Array.from([1, 2, 3])))
    expect(broken.faults[0]).toBe("The picture egui/trial/box.light.png cannot be read: this is no PNG.")
  })
})

describe("what stands in a picture", () => {
  test("is the smallest box around all that has another colour than its corner", () => {
    const box = { x: 60, y: 40, width: 24, height: 12 }
    expect(contentOf(trialPicture(box))).toEqual(box)
    const corner = { x: 399, y: 199, width: 1, height: 1 }
    expect(contentOf(trialPicture(corner))).toEqual(corner)
    expect(contentOf(trialPicture())).toBeUndefined()
  })
})
