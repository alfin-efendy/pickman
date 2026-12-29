import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { flatten, readIcons } from "./icons"

const DESIGN = join(import.meta.dir, "..", "..", "design")

/** The names of components.md. */
const NAMES = [
  "check",
  "chevron",
  "close",
  "more",
  "search",
  "eye",
  "eyeOff",
  "pencil",
  "copy",
  "trash",
  "info",
  "warning",
  "error",
  "plus",
]

const file = (name: string) => join(DESIGN, "icons", `${name}.svg`)

/** The icons whose file is missing or does not hold what a test asks for. */
const wrong = (holds: (svg: string) => boolean) =>
  NAMES.filter((name) => !existsSync(file(name)) || !holds(readFileSync(file(name), "utf8")))

/** Every value that a file gives to an attribute. */
const values = (svg: string, attribute: string) =>
  [...svg.matchAll(new RegExp(` ${attribute}="([^"]*)"`, "g"))].map((found) => found[1])

describe("design/icons/", () => {
  test("holds one SVG for each of the 14 names, and nothing else", () => {
    const files = existsSync(join(DESIGN, "icons")) ? readdirSync(join(DESIGN, "icons")) : []
    expect(files.sort()).toEqual(NAMES.map((name) => `${name}.svg`).sort())
  })

  test("each stands on a grid of 16", () => {
    expect(wrong((svg) => values(svg, "viewBox").join() === "0 0 16 16")).toEqual([])
  })

  test("each has lines of 1.5 with round ends", () => {
    const round = (svg: string) =>
      values(svg, "stroke-width").join() === "1.5" && values(svg, "stroke-linecap").join() === "round"
    expect(wrong(round)).toEqual([])
  })

  test("each path is open, and nothing is filled", () => {
    const open = (svg: string) => values(svg, "fill").join() === "none" && !/z/i.test(values(svg, "d").join())
    expect(wrong(open)).toEqual([])
  })

  test("no line leaves the grid, with half of its width around it", () => {
    const icons = readIcons(DESIGN)
    expect(icons.length).toBe(NAMES.length)
    const outside = icons.filter((icon) =>
      icon.paths
        .flatMap(flatten)
        .flat()
        .some((point) => point.some((at) => at < 0.75 || at > 15.25)),
    )
    expect(outside.map((icon) => icon.name)).toEqual([])
  })

  test("error is a cross inside the circle of info, so that nobody takes one for the other", () => {
    const lines = (name: string) => readIcons(DESIGN).find((icon) => icon.name === name)!.paths
    const [circle, ...cross] = lines("error")
    expect(circle).toBe(lines("info")[0]!)
    const ends = cross.map((path) => flatten(path).flat())
    expect(ends).toEqual([
      [
        [6, 6],
        [10, 10],
      ],
      [
        [10, 6],
        [6, 10],
      ],
    ])
  })
})

describe("the reader of the icons", () => {
  const places: string[] = []
  afterEach(() => {
    for (const place of places.splice(0)) rmSync(place, { recursive: true, force: true })
  })

  const HEAD =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="none" ' +
    'stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'
  const read = (svg: string) => {
    const design = mkdtempSync(join(tmpdir(), "pickman-icons-"))
    places.push(design)
    mkdirSync(join(design, "icons"))
    writeFileSync(join(design, "icons", "trial.svg"), svg)
    return readIcons(design)
  }

  test("gives the name and the paths of a file", () => {
    expect(read(`${HEAD}\n  <path d="M4 6L8 10"/>\n  <path d="M1 1H3"/>\n</svg>\n`)).toEqual([
      { name: "trial", paths: ["M4 6L8 10", "M1 1H3"] },
    ])
  })

  for (const [what, svg] of [
    ["another grid", `${HEAD.replace("0 0 16 16", "0 0 24 24")}<path d="M4 6L8 10"/></svg>`],
    ["another line", `${HEAD.replace('"1.5"', '"2"')}<path d="M4 6L8 10"/></svg>`],
    ["a path with a line of its own", `${HEAD}<path stroke-width="2" d="M4 6L8 10"/></svg>`],
    ["a closed path", `${HEAD}<path d="M4 6L8 10H4Z"/></svg>`],
    ["a command it cannot flatten", `${HEAD}<path d="M4 6A2 2 0 0 1 8 10"/></svg>`],
    ["a command that lacks a number", `${HEAD}<path d="M4 6L8"/></svg>`],
    ["another shape", `${HEAD}<circle cx="8" cy="8" r="2"/></svg>`],
    ["a file without a path", `${HEAD}</svg>`],
  ] as const) {
    test(`refuses ${what} and names the file`, () => {
      expect(() => read(svg)).toThrow("design/icons/trial.svg")
    })
  }
})

describe("flatten", () => {
  test("gives one list of points for each line of a path", () => {
    const lines = flatten("M4 6L8 10L12 6M1 2H3V5").map((line) => line.join(" "))
    expect(lines).toEqual(["4,6 8,10 12,6", "1,2 3,2 3,5"])
  })

  test("follows a curve within a hundredth of the grid", () => {
    // A quarter of a circle around 8, 8 with radius 6; the curve itself is within 0.002 of it.
    const line = flatten("M8 2C11.3137 2 14 4.6863 14 8")[0]!
    expect([line[0], line.at(-1)]).toEqual([
      [8, 2],
      [14, 8],
    ])
    const off = line.slice(1).map(([x, y], at) => {
      const [fromX, fromY] = line[at]!
      return Math.abs(Math.hypot((x + fromX) / 2 - 8, (y + fromY) / 2 - 8) - 6)
    })
    expect(Math.max(...off)).toBeLessThan(0.013)
  })
})
