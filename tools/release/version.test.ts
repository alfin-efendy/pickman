import { expect, test } from "bun:test"

import { isVersion } from "./version"

test("a version has three numbers, and a name behind them when it is a trial", () => {
  const versions = ["0.0.0", "0.0.1", "0.10.0", "1.20.300", "0.0.1-try", "0.1.0-rc.1", "0.1.0-2a.0"]
  expect(versions.filter((text) => !isVersion(text))).toEqual([])
})

test("any other text is none", () => {
  const numbers = [
    "",
    "1",
    "0.1",
    "0.0.1.2",
    "v0.0.1",
    "00.0.1",
    "0.01.0",
    " 0.0.1",
    "0.0.1\n",
    "0,0,1",
    "0.0.x",
  ]
  const names = ["next", "^0.0.1", "0.0.1-", "0.0.1-01", "0.0.1-a..b", "0.0.1-a_b", "0.0.1+1"]
  expect([...numbers, ...names].filter(isVersion)).toEqual([])
})
