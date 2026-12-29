import { afterEach, beforeEach, expect, spyOn, test } from "bun:test"

import { report } from "./report"

const told: string[] = []
let warn: ReturnType<typeof spyOn>
const build = process.env.NODE_ENV

beforeEach(() => {
  told.length = 0
  warn = spyOn(console, "warn").mockImplementation((line: string) => void told.push(line))
})
afterEach(() => {
  warn.mockRestore()
  process.env.NODE_ENV = build
})

test("writes one line for each place, which starts with pickman: and names the place", () => {
  report("Select", "no entry has the value `large`.")
  report("Select", "no entry has the value `small`.")
  report("Dialog", "it has no title.")
  expect(told).toEqual([
    "pickman: Select: no entry has the value `large`.",
    "pickman: Dialog: it has no title.",
  ])
})

test("writes nothing in a build for production", () => {
  process.env.NODE_ENV = "production"
  report("Toast", "it has no title.")
  expect(told).toEqual([])
})
