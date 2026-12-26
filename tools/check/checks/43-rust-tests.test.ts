import { afterEach, describe, expect, test } from "bun:test"

import { onPath, removeSandboxes, runCheck, sandbox, trialRust } from "../sandbox"

afterEach(removeSandboxes)

const source = "pub fn two() -> i32 {\n    2\n}\n"

const passing = [
  "//! The integration tests of the trial crate.",
  "",
  "#[test]",
  "fn two_is_two() {",
  "    assert_eq!(trial::two(), 2);",
  "}",
  "",
].join("\n")

const failing = [
  "//! The integration tests of the trial crate.",
  "",
  "#[test]",
  "fn two_is_three() {",
  "    assert_eq!(trial::two(), 3);",
  "}",
  "",
].join("\n")

const place = (test: string) =>
  sandbox({ checks: ["43-rust-tests.ts"], write: trialRust(source, { test }), git: true })

describe("the check for the tests of Rust", () => {
  test("passes while every test of the workspace passes", () => {
    const ran = runCheck(place(passing), "rust")
    if (!onPath("cargo")) {
      expect({ cargo: "not on the PATH", named: ran.text.toLowerCase().includes("cargo") }).toEqual({
        cargo: "not on the PATH",
        named: true,
      })
      return
    }
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
  }, 300_000)

  test("a failing test fails the check, and names the test", () => {
    if (!onPath("cargo")) return
    const ran = runCheck(place(failing), "rust")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("two_is_three")
  }, 300_000)
})
