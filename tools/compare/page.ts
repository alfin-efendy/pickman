// The page of `bun run compare`: every example in a row for light and one for dark, the web beside
// Flutter beside egui. The three pictures of a row always have one scale, so that their sizes can be
// compared. The page needs no script; what it looks like stands in page.css.

import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import type { Platform } from "../contracts/types"
import { PLATFORMS, SYSTEMS } from "../pictures/compare"
import { decode } from "../pictures/png"
import { contentOf, type Box } from "./content"
import { pagesOf, type Failure, type Made, type Page, type Place, type Row } from "./rows"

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

const text = (words: string) => Bun.escapeHTML(words)

export function comparePage(made: Made): ComparePage {
  const { pages, nowhere } = pagesOf(made)
  const broken = (Object.entries(made.failures) as [Platform, Failure][]).map(([platform, failure]) => ({
    ...failure,
    line: `${opening(platform)} broke down: ${failure.reason.replace(/\.$/, "")}.`,
  }))
  const faults: string[] = []
  const sections = pages.map((page) => sectionOf(page, made.folder, faults))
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
<p>${madeWhen()} A picture shows what stands in the window of its example. Follow it to see it whole.</p>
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

/** One page of the galleries. What is wrong with its pictures goes to `faults`. */
function sectionOf(page: Page, folder: string, faults: string[]): string {
  const examples = page.examples.map(({ name, rows }) => {
    const both = rows.map((row) => rowOf(row, `${page.name}, ${name}`, folder, faults))
    return `<article>\n<h3>${text(name)}</h3>\n${both.join("\n")}\n</article>`
  })
  return `<section id="${text(page.name)}">\n<h2>${text(page.name)}</h2>\n${examples.join("\n")}\n</section>`
}

/** The three places of an example, which is called such as "spinner, medium", in one mode. */
function rowOf({ mode, places }: Row, example: string, folder: string, faults: string[]): string {
  const shown = places.map(({ platform, place }) => {
    if ("missing" in place && place.isFault) {
      faults.push(`${opening(platform)} made no picture of ${example} in ${mode}.`)
    }
    return { platform, ...show(place, folder, faults) }
  })
  // The widest of the three says how far all of them shrink to fit.
  const widest = (of: "cut" | "window") =>
    Math.max(1, ...shown.map((one) => ("missing" in one ? 1 : one[of].width)))
  const figures = shown.map((one) => {
    const title = TITLES[one.platform]
    return figure(title, one, `${title}, ${example}, ${mode}`)
  })
  return `<div class="row" style="--widest-cut: ${widest("cut")}; --widest-window: ${widest("window")}">
<p class="mode">${mode}</p>
${figures.join("\n")}
</div>`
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
    return { path, window, cut: withMargin(box, window), size: `${box.width} × ${box.height}` }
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

function figure(title: string, shown: Shown, name: string): string {
  if ("missing" in shown) {
    return `<figure><figcaption><b>${title}</b></figcaption><p class="missing">${text(shown.missing)}</p></figure>`
  }
  const { path, window, cut, size } = shown
  const box = [
    `--cut-x: ${cut.x}; --cut-y: ${cut.y}; --cut-width: ${cut.width}; --cut-height: ${cut.height}`,
    `--window-width: ${window.width}; --window-height: ${window.height}`,
  ].join("; ")
  return `<figure>
<figcaption><b>${title}</b> ${size} <small>in a window of ${window.width} × ${window.height}</small></figcaption>
<a class="picture" href="${text(path)}" style="${box}"><img src="${text(path)}" alt="${text(name)}" loading="lazy"></a>
</figure>`
}
