// Reads design/icons/: one SVG for each icon, on a grid of 16, with lines of 1.5 and round ends.
// The folder is the list of the icons. A file that a platform could not draw is refused here, so
// a path is made of lines (M, L, H, V) and curves (C) on absolute places, and it is never closed:
// a line has two round ends, and nothing is filled.

import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"

export const GRID = 16
export const LINE = 1.5

/** What the first line of every file says. */
const HEAD =
  `<svg xmlns="http://www.w3.org/2000/svg" width="${GRID}" height="${GRID}" viewBox="0 0 ${GRID} ${GRID}" ` +
  `fill="none" stroke="currentColor" stroke-width="${LINE}" stroke-linecap="round" stroke-linejoin="round">`

/** How far a flattened curve may lie beside the real one, in units of the grid. */
const TOLERANCE = 0.01

export type Icon = {
  name: string
  /** The `d` of each path. */
  paths: string[]
}
export type Point = [x: number, y: number]

/** Every icon, in the order of the names. */
export function readIcons(designRoot: string): Icon[] {
  const folder = join(designRoot, "icons")
  return readdirSync(folder)
    .sort()
    .map((file) => {
      const refuse = (reason: string) => new Error(`design/icons/${file}: ${reason}`)
      const name = /^([a-z][a-zA-Z]*)\.svg$/.exec(file)?.[1]
      if (name === undefined) throw refuse("is no SVG with a name in camel case")
      const svg = readFileSync(join(folder, file), "utf8").trim()
      if (!svg.startsWith(HEAD)) throw refuse(`does not begin with ${HEAD}`)
      const body = /^((?:\s*<path d="[^"]*"\/>)+)\s*<\/svg>$/.exec(svg.slice(HEAD.length))?.[1]
      if (body === undefined) throw refuse('holds something else than <path d="..."/>, or no path')
      const paths = [...body.matchAll(/ d="([^"]*)"/g)].map((found) => found[1] as string)
      try {
        paths.forEach(flatten)
      } catch (error) {
        throw refuse((error as Error).message)
      }
      return { name, paths }
    })
}

/** How many numbers a command takes. */
const NUMBERS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6 }

/** The lines of a path as points, for the platforms that read no SVG. Curves become short lines. */
export function flatten(path: string): Point[][] {
  const lines: Point[][] = []
  for (const [command, letter, rest] of path.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const numbers = (rest as string)
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map(Number)
    const wanted = NUMBERS[letter as string]
    if (wanted === undefined) throw new Error(`the command ${letter} is none of M, L, H, V and C`)
    if (numbers.length !== wanted || numbers.some(Number.isNaN))
      throw new Error(`the command ${command.trim()} does not hold ${wanted} numbers`)
    if (letter === "M") {
      lines.push([numbers as Point])
      continue
    }
    const line = lines.at(-1)
    if (line === undefined) throw new Error("a path begins with M")
    const from = line.at(-1) as Point
    if (letter === "L") line.push(numbers as Point)
    else if (letter === "H") line.push([numbers[0] as number, from[1]])
    else if (letter === "V") line.push([from[0], numbers[0] as number])
    else line.push(...curve(from, numbers as Curve))
  }
  return lines
}

type Curve = [number, number, number, number, number, number]

/** The points of a cubic curve behind its first one. */
function curve([x0, y0]: Point, [x1, y1, x2, y2, x3, y3]: Curve): Point[] {
  // A chord lies at most this bend / steps² × 3 / 4 beside the curve.
  const bend = Math.max(
    Math.hypot(x0 - 2 * x1 + x2, y0 - 2 * y1 + y2),
    Math.hypot(x1 - 2 * x2 + x3, y1 - 2 * y2 + y3),
  )
  const steps = Math.max(1, Math.ceil(Math.sqrt((0.75 * bend) / TOLERANCE)))
  const round = (value: number) => Math.round(value * 1000) / 1000
  return Array.from({ length: steps }, (_, step) => {
    const t = (step + 1) / steps
    const u = 1 - t
    const at = (a: number, b: number, c: number, d: number) =>
      round(u ** 3 * a + 3 * u ** 2 * t * b + 3 * u * t ** 2 * c + t ** 3 * d)
    return [at(x0, x1, x2, x3), at(y0, y1, y2, y3)]
  })
}
