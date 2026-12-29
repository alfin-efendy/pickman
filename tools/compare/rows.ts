// What stands where on the page of `bun run compare`: each example in light and in dark, and for each
// platform its picture or the reason why it has none. Nothing is left out in silence.

import { existsSync, readdirSync } from "node:fs"

import { componentNamed } from "../contracts/names"
import type { Design } from "../contracts/read"
import { NOT_BUILT_YET, PLATFORMS } from "../contracts/types"
import type { Contract, Example as Written, Platform } from "../contracts/types"
import { PLATFORMS as GALLERIES } from "../pictures/compare"

export const MODES = ["light", "dark"] as const
export type Mode = (typeof MODES)[number]

/** Why a platform broke down, and the last lines it said. */
export type Failure = { reason: string; said: string[] }

export type Made = {
  /** Where <platform>/<page>/<example>.<light|dark>.png stand. The page belongs into it too. */
  folder: string
  design: Design
  failures: { [platform in Platform]?: Failure }
  /** The one page that is wanted. Without it, every page is. */
  asked?: string
}

/** A picture by its path below the folder, or why there is none. `isFault` when there should be one. */
export type Place = { picture: string } | { missing: string; isFault: boolean }
export type Row = { mode: Mode; places: { platform: Platform; place: Place }[] }
export type Example = { name: string; rows: Row[] }
export type Page = { name: string; examples: Example[] }

/** `nowhere` names the components that no platform has built, when they are not shown. */
export type Pages = { pages: Page[]; nowhere: string[] }

/** The pages with the tokens and the motion come first, as in the galleries. */
const FIRST = ["tokens", "motion"]
const place = (page: string) => (FIRST.includes(page) ? FIRST.indexOf(page) : FIRST.length)
const inOrder = (a: string, b: string) => place(a) - place(b) || (a < b ? -1 : 1)

export function pagesOf({ folder, design, failures, asked }: Made): Pages {
  const pictures = picturesIn(folder)
  const contracts = new Map(design.contracts.map((one) => [componentNamed(one.name)?.file ?? one.name, one]))
  const isBuilt = (contract: Contract) => PLATFORMS.some((platform) => contract.platforms[platform] === true)

  const drawn = [...pictures].map((picture) => picture.split("/")[1] as string)
  const every = [...new Set([...drawn, ...contracts.keys()])].sort(inOrder)
  const isShown = (page: string) => {
    const contract = contracts.get(page)
    return asked === undefined ? contract === undefined || isBuilt(contract) : page === asked
  }

  const pages = every.filter(isShown).map((name) => {
    const contract = contracts.get(name)
    const written = (contract && design.galleries.get(contract.name)?.examples) ?? []
    const names = new Set([...written.map((example) => example.name), ...drawnOn(name, pictures)])
    const examples = [...names].map((example): Example => {
      const about = { page: name, example, contract, written, pictures, failures }
      const placeOf = (platform: Platform, mode: Mode) => ({
        platform,
        place: placeFor(platform, mode, about),
      })
      const rows = MODES.map((mode) => ({ mode, places: PLATFORMS.map((one) => placeOf(one, mode)) }))
      return { name: example, rows }
    })
    return { name, examples }
  })
  return { pages, nowhere: asked === undefined ? every.filter((page) => !isShown(page)) : [] }
}

/** Every picture below the folder, by its path with forward slashes. */
function picturesIn(folder: string): Set<string> {
  const paths = PLATFORMS.filter((platform) => existsSync(`${folder}/${platform}`)).flatMap((platform) =>
    readdirSync(`${folder}/${platform}`, { recursive: true, encoding: "utf8" }).map(
      (path) => `${platform}/${path.replaceAll("\\", "/")}`,
    ),
  )
  return new Set(paths.filter((path) => /^[^/]+\/[^/]+\/[^/]+\.(?:light|dark)\.png$/.test(path)))
}

/** The examples of a page of which any platform made a picture, in the order of their names. */
const drawnOn = (page: string, pictures: Set<string>): string[] =>
  [...pictures]
    .map((picture) => picture.split("/") as [string, string, string])
    .filter(([, of]) => of === page)
    .map(([, , file]) => file.replace(/\.(?:light|dark)\.png$/, ""))
    .sort()

type About = {
  page: string
  example: string
  contract: Contract | undefined
  written: Written[]
  pictures: Set<string>
  failures: Made["failures"]
}

function placeFor(platform: Platform, mode: Mode, about: About): Place {
  const { page, example, contract, pictures } = about
  const picture = `${platform}/${page}/${example}.${mode}.png`
  if (pictures.has(picture)) return { picture }

  // What the design says holds whether the platform broke down or not. A component that never comes
  // has a reason of its own, which says more than the platforms of one example.
  const says = contract?.platforms[platform]
  if (typeof says === "string" && says !== NOT_BUILT_YET) return { missing: says, isFault: false }
  const only = platformsWith(about)
  if (!only.includes(platform)) {
    const names = only.map((one) => GALLERIES[one].name).join(" and ")
    return { missing: `Only on ${names}.`, isFault: false }
  }
  // One picture of a page shows that the platform has built it. An example without one is then lost, or
  // has another name there, and is not still to come.
  const hasPage = [...pictures].some((one) => one.startsWith(`${platform}/${page}/`))
  if (says === NOT_BUILT_YET && !hasPage) return { missing: says, isFault: false }

  // The failure itself is told once, at the top of the page.
  if (about.failures[platform]) {
    const { name } = GALLERIES[platform]
    return { missing: `No picture, because ${name} broke down.`, isFault: false }
  }
  // A page without a contract is written by hand on each platform, and some may not have it yet.
  if (contract === undefined && !hasPage) return { missing: NOT_BUILT_YET, isFault: false }
  return { missing: "No picture was made.", isFault: true }
}

/** The platforms that `only` names. Two examples of one name on different platforms count as one. */
function platformsWith({ example, written }: About): readonly Platform[] {
  const named = written.filter(({ name }) => name === example)
  if (named.length === 0 || named.some(({ only }) => only === undefined)) return PLATFORMS
  return PLATFORMS.filter((platform) => named.some(({ only }) => only?.includes(platform)))
}
