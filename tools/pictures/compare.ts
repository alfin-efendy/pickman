// Makes the pictures of a platform and compares them, pixel by pixel, with the accepted ones.
// `bun run pictures` and the three checks of the pictures both start here.

import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { dirname, join } from "node:path"

import { BUN } from "../check/tool"
import { DISTRIBUTION, eachLine, makeInLinux, whyNoLinux } from "./linux"
import { decode, encode } from "./png"
import type { Picture } from "./png"
import { inTurn } from "./turn"

/**
 * The three platforms. Letters and edges differ between systems, so the pictures of each belong to
 * one: `system` as Node names it. `accepted` is where the accepted ones stand, in scale 1.
 */
export const PLATFORMS = {
  web: { name: "the web", system: "linux", accepted: "web/gallery/pictures" },
  flutter: { name: "Flutter", system: "linux", accepted: "flutter/gallery/pictures" },
  egui: { name: "egui", system: "win32", accepted: "rust/gallery/pictures" },
} as const

export type Platform = keyof typeof PLATFORMS

export const isPlatform = (name: string): name is Platform => Object.hasOwn(PLATFORMS, name)

/** The systems by the names people use. */
export const SYSTEMS: Record<string, string> = { linux: "Linux", win32: "Windows", darwin: "macOS" }

/** Where a run lays down what it made: `new`, `accepted` and `difference`, below the root. */
export const madeIn = (platform: Platform) => `build/pictures/${platform}`

export const hasPlatform = (root: string, platform: Platform) =>
  existsSync(join(root, "tools", "pictures", `${platform}.ts`))

const WORDS = "[a-z0-9]+(?:-[a-z0-9]+)*"

/** The name of a page: lower case, with hyphens. */
export const isPage = (name: string) => new RegExp(`^${WORDS}$`).test(name)

const isPicture = (path: string) => new RegExp(`^${WORDS}/${WORDS}\\.(?:light|dark)\\.png$`).test(path)

/**
 * One picture that is not as accepted, by its path below the folder of the accepted ones. An
 * "unreadable" one cannot be compared and is never accepted. `content` is the file that was made.
 */
export type Finding = {
  picture: string
  what: "new" | "differs" | "left over" | "unreadable"
  why: string
  content?: Uint8Array
}

/** `accepted` says whether the findings were taken into the accepted pictures. */
export type Comparison = { made: number; findings: Finding[]; accepted: boolean }

/**
 * Makes the pictures of a page, or of every page, on this machine as it is. It throws when the
 * platform breaks down, with what it said.
 */
export async function makeHere(
  root: string,
  platform: Platform,
  pages: string[],
  folder: string,
  scale: number,
  log: (line: string) => void,
): Promise<number> {
  const one = [BUN, join(root, "tools", "pictures", "one.ts"), platform, folder, String(scale), ...pages]
  // Inside the distribution, a run takes turns with those that come from Windows.
  const inside = process.platform === "linux" && process.env["WSL_DISTRO_NAME"] === DISTRIBUTION
  const ran = Bun.spawn(inside ? ["bash", join(root, "tools", "pictures", "in-turn.sh"), ...one] : one, {
    cwd: root,
    stdin: inside ? "pipe" : "ignore",
    stdout: "pipe",
    stderr: "pipe",
  })
  await Promise.all([eachLine(ran.stdout, log), eachLine(ran.stderr, log)])
  return await ran.exited
}

/** Every PNG of a folder, or of one page of it, by its path with forward slashes. */
function picturesIn(folder: string, page: string | undefined): string[] {
  if (!existsSync(folder)) return []
  return readdirSync(folder, { recursive: true, encoding: "utf8" })
    .map((path) => path.replaceAll("\\", "/"))
    .filter((path) => path.endsWith(".png") && (page === undefined || path.startsWith(`${page}/`)))
    .sort()
}

/**
 * Makes the pictures on the system they belong to and compares them. With `accept`, the new ones become
 * the accepted ones, unless one is unreadable; without it the accepted ones are only read. It throws
 * when there is nothing to compare: the system is out of reach, the platform broke down, or a picture
 * has a name that no example has.
 */
export async function comparePictures(
  root: string,
  platform: Platform,
  page: string | undefined,
  log: (line: string) => void,
  accept = false,
): Promise<Comparison> {
  const { name, system } = PLATFORMS[platform]
  const inLinux = system === "linux" && process.platform === "win32"
  if (!inLinux && process.platform !== system) {
    throw new Error(
      `the pictures of ${name} are made on ${SYSTEMS[system]}, and this is ${SYSTEMS[process.platform]}`,
    )
  }
  if (inLinux) {
    const why = whyNoLinux()
    if (why !== undefined) throw new Error(`the pictures of ${name} are made on Linux, in WSL. ${why}`)
  }

  // A run from Windows and one from inside the distribution may use one checkout, and neither sees the
  // turn of the other. So each system works in a folder of its own, and what it made is moved at the end.
  const build = join(root, ...madeIn(platform).split("/"))
  const work = `${build}.${process.platform}`
  const waits = () => log(`waits for another run that makes the pictures of ${name} in this checkout`)
  return await inTurn(`${work}.turn`, waits, async () => {
    rmSync(work, { recursive: true, force: true })
    let comparison: Omit<Comparison, "accepted">
    try {
      comparison = await makeAndCompare(root, platform, page, work, inLinux, log)
    } finally {
      await putInPlace(work, build)
    }
    const { findings } = comparison
    const accepted = accept && findings.every(({ what }) => what !== "unreadable")
    if (accepted) acceptPictures(root, platform, findings, `${work}.accepting.png`)
    return { ...comparison, accepted }
  })
}

/** Moves what a run made to where people look for it, in place of what the last one made. */
async function putInPlace(work: string, build: string): Promise<void> {
  for (let turn = 1; ; turn++) {
    try {
      rmSync(build, { recursive: true, force: true })
      renameSync(work, build)
      return
    } catch (error) {
      // A scanner of Windows, or a run of the other system, may hold the folder for a moment.
      if (turn === 25) {
        throw new Error(
          `${build} cannot be replaced; is one of its pictures open? ${error instanceof Error ? error.message : error}`,
          { cause: error },
        )
      }
      await Bun.sleep(200)
    }
  }
}

/** The work of one run: `new`, `accepted` and `difference` below the folder `work`, and what was found. */
async function makeAndCompare(
  root: string,
  platform: Platform,
  page: string | undefined,
  work: string,
  inLinux: boolean,
  log: (line: string) => void,
): Promise<Omit<Comparison, "accepted">> {
  const { name, accepted } = PLATFORMS[platform]
  const [made, before, difference] = ["new", "accepted", "difference"].map((one) => join(work, one)) as [
    string,
    string,
    string,
  ]
  const pages = page === undefined ? [] : [page]

  mkdirSync(made, { recursive: true })
  const code = await (inLinux ? makeInLinux : makeHere)(root, platform, pages, made, 1, log)
  if (code !== 0) {
    throw new Error(
      `the pictures of ${name} were not made: tools/pictures/${platform}.ts ended with ${code}${inLinux ? ` in ${DISTRIBUTION}` : ""}`,
    )
  }

  const now = picturesIn(made, page)
  const odd = now.filter((picture) => !isPicture(picture))
  if (odd.length > 0) {
    throw new Error(
      `a picture is called <page>/<example>.<light|dark>.png, and these are not: ${odd.join(", ")}`,
    )
  }
  const everyAccepted = picturesIn(join(root, ...accepted.split("/")), undefined)
  const were = everyAccepted.filter((picture) => page === undefined || picture.startsWith(`${page}/`))
  if (now.length === 0 && (page === undefined || were.length === 0)) {
    throw new Error(
      `the gallery of ${name} made no picture${page === undefined ? "" : ` of the page ${page}`}`,
    )
  }

  const findings: Finding[] = []
  const lay = (folder: string, picture: string, content: Uint8Array) => {
    mkdirSync(dirname(join(folder, picture)), { recursive: true })
    writeFileSync(join(folder, picture), content)
  }
  for (const picture of [...new Set([...now, ...were])].sort()) {
    const old = were.includes(picture) ? readFileSync(join(root, accepted, picture)) : undefined
    if (!now.includes(picture)) {
      if (old !== undefined) lay(before, picture, old)
      findings.push({ picture, what: "left over", why: "no example makes it any more" })
      continue
    }
    const content = readFileSync(join(made, picture))
    const read = tryToRead(content)
    if ("why" in read) {
      if (old !== undefined) lay(before, picture, old)
      findings.push({ picture, what: "unreadable", why: `the new picture cannot be read: ${read.why}` })
      continue
    }
    if (old === undefined) {
      findings.push({ picture, what: "new", why: "no accepted picture stands beside it", content })
      continue
    }
    const found = differ(old, read)
    if (found === undefined) continue
    lay(before, picture, old)
    if (found.marked !== undefined) lay(difference, picture, encode(found.marked))
    findings.push({ picture, what: "differs", why: found.why, content })
  }
  // The other pages are not compared, but no run says that all is well beside a broken picture.
  const others = everyAccepted.filter((one) => !were.includes(one))
  const broken = brokenAmong(others, join(root, ...accepted.split("/")), (picture, content) =>
    lay(before, picture, content),
  )
  findings.push(...broken)
  return { made: now.length, findings }
}

/** The accepted pictures of other pages, in `folder`, that cannot be read. Each is laid beside the rest. */
function brokenAmong(
  pictures: string[],
  folder: string,
  lay: (picture: string, content: Uint8Array) => void,
): Finding[] {
  return pictures.flatMap((picture): Finding[] => {
    const old = readFileSync(join(folder, picture))
    const read = tryToRead(old)
    if (!("why" in read)) return []
    lay(picture, old)
    const why = `the accepted picture of another page cannot be read: ${read.why}`
    return [{ picture, what: "unreadable", why }]
  })
}

/** A picture, or why its file is none. */
function tryToRead(file: Uint8Array): Picture | { why: string } {
  try {
    return decode(file)
  } catch (error) {
    return { why: error instanceof Error ? error.message : String(error) }
  }
}

/** The colour that marks a pixel that differs. It belongs to no palette of the kit. */
const MARK = [255, 0, 255, 255]

/**
 * What differs between two pictures, or undefined when every pixel is the same. In the marked picture
 * the pixels that differ stand out, over a pale copy of the accepted one.
 */
export function differ(old: Uint8Array, b: Picture): { why: string; marked?: Picture } | undefined {
  const a = tryToRead(old)
  if ("why" in a) return { why: `the accepted picture cannot be read: ${a.why}` }
  const width = Math.max(a.width, b.width)
  const height = Math.max(a.height, b.height)
  const marked = new Uint8Array(width * height * 4)
  let many = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const to = (y * width + x) * 4
      const inside = x < a.width && y < a.height && x < b.width && y < b.height
      const [i, j] = [(y * a.width + x) * 4, (y * b.width + x) * 4]
      if (inside && [0, 1, 2, 3].every((part) => a.data[i + part] === b.data[j + part])) {
        const gray = ((a.data[i] as number) + (a.data[i + 1] as number) + (a.data[i + 2] as number)) / 3
        marked.set([204 + gray / 5, 204 + gray / 5, 204 + gray / 5, 255], to)
      } else {
        marked.set(MARK, to)
        many++
      }
    }
  }
  if (many === 0) return undefined
  const sizes =
    a.width === b.width && a.height === b.height
      ? ""
      : `, and it is ${b.width} by ${b.height} instead of ${a.width} by ${a.height}`
  return { why: `${many} of ${width * height} pixels${sizes}`, marked: { width, height, data: marked } }
}

/**
 * Makes the new pictures the accepted ones and deletes those that are left over. Each is written to
 * the file `part` first and then moved to its place, so no accepted picture is ever half written.
 */
function acceptPictures(root: string, platform: Platform, findings: Finding[], part: string): void {
  const accepted = join(root, ...PLATFORMS[platform].accepted.split("/"))
  for (const { picture, content } of findings) {
    const place = join(accepted, picture)
    if (content === undefined) {
      rmSync(place)
      if (readdirSync(dirname(place)).length === 0) rmdirSync(dirname(place))
      continue
    }
    mkdirSync(dirname(place), { recursive: true })
    writeFileSync(part, content)
    renameSync(part, place)
  }
}
