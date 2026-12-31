// The page of `bun run compare`: every example in a row for light and one for dark, the web beside
// Flutter beside egui. The pictures of an example always have one scale, so that their sizes can be
// compared. The page needs no script; what it looks like stands in page.css.

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import type { Platform } from "../contracts/types"
import { readTokens } from "../generate/tokens"
import { PLATFORMS, SYSTEMS } from "../pictures/compare"
import { decode } from "../pictures/png"
import { contentOf, type Box } from "./content"
import { pagesOf, type Example, type Failure, type Made, type Page, type Place } from "./rows"

/** How many pixels of a picture are one px of its window. */
export const SCALE = 2

/** How much of the window is shown around what stands in it, in px of the window. */
const MARGIN = 16

const TITLES: Record<Platform, string> = { web: "Web", flutter: "Flutter", egui: "egui" }

const MOCKUPS = join(import.meta.dir, "../../docs/specs/2026-12-26-ui-kit-foundation/mockups")

/** `faults` is what keeps the run from being a success, a line each. */
export type ComparePage = { html: string; pages: string[]; faults: string[] }

/** What is shown at a place: a picture, whose boxes are in px of its window, or words alone. */
type Shown = { path: string; window: Box; cut: Box; size: string } | { missing: string }

/** What the pictures tell while they are read: what is wrong with them, and the window of each. */
type Learned = { faults: string[]; windows: { platform: Platform; size: string }[] }

const text = (words: string) => Bun.escapeHTML(words)

const sizeOf = ({ width, height }: Box) => `${width} × ${height}`

export function comparePage(made: Made): ComparePage {
  const { pages, nowhere } = pagesOf(made)
  const broken = (Object.entries(made.failures) as [Platform, Failure][]).map(([platform, failure]) => ({
    ...failure,
    line: `${opening(platform)} broke down: ${failure.reason.replace(/\.$/, "")}.`,
  }))
  const learned: Learned = { faults: [], windows: [] }
  const { faults } = learned
  const sections = pages.map((page) => sectionOf(page, made.folder, learned))
  const links = pages.map(({ name }) => `<a href="#${text(name)}">${text(name)}</a>`)

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>pickman: the three platforms side by side</title>
<style>
${readFileSync(join(import.meta.dir, "page.css"), "utf8")}</style>
</head>
<body>
<header>
<h1>The three platforms side by side</h1>
<p>${madeWhen()} Each picture is cut to what stands in it. Click it to see its whole window.</p>
<p id="meant">${meant(learned.windows)}</p>
${mockups()}
${nowhere.length === 0 ? "" : `<p>No platform has built these yet: ${text(nowhere.join(", "))}.</p>`}
${faultsOf(broken, faults)}
</header>
<div class="bar">
<nav aria-label="Pages">${links.join("\n")}</nav>
${CHOICES}
</div>
<main>
${sections.join("\n")}
</main>
</body>
</html>
`
  return {
    html,
    pages: pages.map(({ name }) => name),
    faults: [...broken.map(({ line }) => line), ...faults],
  }
}

/** How all pictures are shown. page.css reads what is chosen. */
const CHOICES = `<form>
<fieldset><legend>Size</legend>
<label><input type="radio" name="size" id="size-fit" checked>to fit</label>
<label><input type="radio" name="size" id="size-1">100%</label>
<label><input type="radio" name="size" id="size-2">200%</label>
<label><input type="radio" name="size" id="size-4">400%</label>
</fieldset>
<fieldset><legend>Show</legend>
<label><input type="radio" name="show" id="show-cut" checked>what stands in it</label>
<label><input type="radio" name="show" id="show-window">the whole window</label>
</fieldset>
</form>`

/** A platform at the start of a sentence. */
const opening = (platform: Platform) => PLATFORMS[platform].name.replace(/^the /, "The ")

function madeWhen(): string {
  const now = new Date().toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short" })
  return `Made on ${SYSTEMS[process.platform] ?? process.platform}, ${text(now)}.`
}

/** A length of the tokens, such as `control.touch.md`, in px. */
const lengthOf = (token: string) => Number(readTokens().get(token)?.light)

/**
 * What differs on purpose, so that nobody takes it for a fault. The windows of most examples are measured, not
 * written down again, and the heights are the tokens that a contract such as that of Button gives as a pair. A
 * part with one height, such as the track of Switch, has it on each platform at 100%, so it is not excused
 * here. The gaps and the end of a narrow window are tokens too. The test holds the 1200 and the 720 to the
 * accepted pictures.
 */
function meant(windows: Learned["windows"]): string {
  const most = (Object.keys(PLATFORMS) as Platform[]).flatMap((platform) => {
    const sizes = Map.groupBy(
      windows.filter((one) => one.platform === platform),
      ({ size }) => size,
    )
    const [first] = [...sizes].sort(([, a], [, b]) => b.length - a.length)
    return first === undefined ? [] : [{ size: first[0], name: PLATFORMS[platform].name }]
  })
  const areAlike = new Set(most.map(({ size }) => size)).size < 2
  const [touch, pointer] = [lengthOf("control.touch.md"), lengthOf("control.pointer.md")]
  const [narrow, wide] = [lengthOf("space.s16"), lengthOf("space.s24")]
  const list = most.map(({ size, name }) => `${size} for ${name}`).join(", ")
  return [
    "Some differences are on purpose and no faults.",
    ...(areAlike
      ? []
      : [`Most windows are ${list}, so whatever fills the width is narrower in a narrower window.`]),
    `With a text of 100%, Switch has one size on all three, and a control such as Button is higher in Flutter, because a finger needs more room: ${touch} px instead of ${pointer} at the medium size.`,
    `With a text of 200%, as in large-text, Button is lower in Flutter: the web and egui double its height to ${2 * pointer}, and Flutter keeps ${touch}, in which the larger text still fits. With a label it is also wider in egui, which doubles the gaps and lines too.`,
    "For such a text, egui zooms in on everything, so a Switch, the box of a Checkbox and the ring of a Radio Group double too. The web and Flutter keep these three as large as at 100%.",
    `Zoomed in, a window of 1200 counts as 600, and less than ${lengthOf("breakpoint.compact")} is narrow. So in egui the padding of a Card and the gap above the panel of Tabs are ${2 * narrow}, twice the ${narrow} of a narrow window, and the web keeps its ${wide}. At 200%, a Card, an Item and every text field are also wider in egui than the 720 of the web, because the column around them grows too. A Textarea is higher as well, 128 instead of 104, because egui doubles its padding.`,
    "egui also counts the space behind a word, so a line can break one word earlier there, as in long-text of Checkbox and Item. Each platform decides by itself after which letter a cut text ends, as in max-lines of Typography and long-text of Badge.",
    "The web and egui put an example in the middle of its window and Flutter at the top, so there an open panel can have more room below it, as in higher-than-its-window of Popover.",
    "A caret blinks, so the pictures of the web and of Flutter leave it out. Those of egui show it, as in focus of Input.",
    "Each platform smooths the edges of letters in its own way, so they look a little bolder or thinner. Up to 1 px of a size comes from rounding and soft edges. The size of an example with an open panel, as in Popover, holds its shadow too, which ends sooner or later on each platform.",
  ].join(" ")
}

/** The approved mockups, to be opened beside the page. */
function mockups(): string {
  if (!existsSync(MOCKUPS)) return ""
  const links = readdirSync(MOCKUPS)
    .filter((file) => file.endsWith(".png"))
    .map(
      (file) => `<a href="${text(pathToFileURL(join(MOCKUPS, file)).href)}">${text(file.slice(0, -4))}</a>`,
    )
  return `<p>The mockups: ${links.join(", ")}.</p>`
}

function faultsOf(broken: (Failure & { line: string })[], faults: string[]): string {
  if (broken.length + faults.length === 0) return ""
  const lines = [
    ...broken.map(({ line, said }) => {
      const all = `<details><summary>What it said</summary><pre>${text(said.join("\n"))}</pre></details>`
      return `${text(line)}${said.length === 0 ? "" : `\n${all}`}`
    }),
    ...faults.map(text),
  ].map((line) => `<li>${line}</li>`)
  return `<section id="faults"><h2>Not every picture is here</h2>\n<ul>\n${lines.join("\n")}\n</ul></section>`
}

/** One page of the galleries. What its pictures tell goes to `learned`. */
function sectionOf(page: Page, folder: string, learned: Learned): string {
  const examples = page.examples.map((example) => articleOf(example, page.name, folder, learned))
  return `<section id="${text(page.name)}">
<h2>${text(page.name)}</h2>
${examples.join("\n")}
</section>`
}

/** An example with its two rows, the one in light and the one in dark. */
function articleOf({ name, rows }: Example, page: string, folder: string, learned: Learned): string {
  const shown = rows.map(({ mode, places }) => ({
    mode,
    places: places.map(({ platform, place }) => {
      if ("missing" in place && place.isFault) {
        learned.faults.push(`${opening(platform)} made no picture of ${page}, ${name} in ${mode}.`)
      }
      const one = show(place, folder, learned.faults)
      if ("window" in one) learned.windows.push({ platform, size: sizeOf(one.window) })
      return { platform, ...one }
    }),
  }))
  // The widest picture says how far all of them shrink to fit.
  const all = shown.flatMap(({ places }) => places)
  const widest = (of: "cut" | "window") =>
    Math.max(1, ...all.map((one) => ("missing" in one ? 1 : one[of].width)))

  const lines = shown.map(({ mode, places }) => {
    const figures = places.map((one) => figure(one, TITLES[one.platform], `${page}, ${name}, ${mode}`))
    return `<div class="row">
<p class="mode">${mode}</p>
${figures.join("\n")}
</div>`
  })
  return `<article>
<h3>${text(name)}</h3>
<div class="rows" style="--widest-cut: ${widest("cut")}; --widest-window: ${widest("window")}">
${lines.join("\n")}
</div>
</article>`
}

/** Reads the picture of a place, to know what to show of it. */
function show(place: Place, folder: string, faults: string[]): Shown {
  if ("missing" in place) return { missing: place.missing }
  const path = place.picture
  try {
    const picture = decode(readFileSync(join(folder, path)))
    const window = { x: 0, y: 0, width: picture.width / SCALE, height: picture.height / SCALE }
    const content = contentOf(picture)
    if (content === undefined) return { path, window, cut: window, size: "nothing stands in it" }
    const box = {
      x: content.x / SCALE,
      y: content.y / SCALE,
      width: content.width / SCALE,
      height: content.height / SCALE,
    }
    return { path, window, cut: withMargin(box, window), size: sizeOf(box) }
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error)
    faults.push(`The picture ${path} cannot be read: ${why}.`)
    return { missing: "Its picture cannot be read." }
  }
}

/** A box and what stands around it, as far as the window goes. */
function withMargin({ x, y, width, height }: Box, window: Box): Box {
  const [left, top] = [Math.max(0, x - MARGIN), Math.max(0, y - MARGIN)]
  const right = Math.min(window.width, x + width + MARGIN)
  const bottom = Math.min(window.height, y + height + MARGIN)
  return { x: left, y: top, width: right - left, height: bottom - top }
}

function figure(shown: Shown, title: string, example: string): string {
  if ("missing" in shown) {
    return `<figure><figcaption><b>${title}</b></figcaption><p class="missing">${text(shown.missing)}</p></figure>`
  }
  const { path, window, cut, size } = shown
  const box = [
    `--cut-x: ${cut.x}; --cut-y: ${cut.y}; --cut-width: ${cut.width}; --cut-height: ${cut.height}`,
    `--window-width: ${window.width}; --window-height: ${window.height}`,
  ].join("; ")
  return `<figure>
<figcaption><b>${title}</b> ${size} <small>in a window of ${sizeOf(window)}</small></figcaption>
<a class="picture" href="${text(path)}" style="${box}"><img src="${text(path)}" alt="${text(`${title}, ${example}`)}" loading="lazy"></a>
</figure>`
}
