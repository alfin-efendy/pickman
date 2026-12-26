import { afterEach, describe, expect, test } from "bun:test"

import { onPath, pathWithout, removeSandboxes, runCheck, runCheckWith, sandbox, trialRust } from "../sandbox"

afterEach(removeSandboxes)

const sound = "pub fn two() -> i32 {\n    2\n}\n"

/** clippy refuses this: the kit denies unwrap outside tests. */
const unwrapping = "pub fn two(value: Option<i32>) -> i32 {\n    value.unwrap()\n}\n"

/** The compiler itself refuses this one. */
const broken = 'pub fn two() -> i32 {\n    "two"\n}\n'

const place = (source: string) =>
  sandbox({ checks: ["42-rust-clippy.ts"], write: trialRust(source), git: true })

describe("the check with cargo clippy", () => {
  test("passes while clippy finds nothing", () => {
    const ran = runCheck(place(sound), "rust")
    if (!onPath("cargo")) {
      expect({ cargo: "not on the PATH", named: ran.text.toLowerCase().includes("cargo") }).toEqual({
        cargo: "not on the PATH",
        named: true,
      })
      return
    }
    expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
  }, 300_000)

  test("a denied unwrap fails the check and names the file and the lint", () => {
    if (!onPath("cargo")) return
    const ran = runCheck(place(unwrapping), "rust")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("src/lib.rs")
    expect(ran.text).toContain("unwrap")
  }, 300_000)

  test("Rust that does not compile fails the check as well", () => {
    if (!onPath("cargo")) return
    const ran = runCheck(place(broken), "rust")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("src/lib.rs")
    expect(ran.text).not.toContain("no failure")
  }, 300_000)

  test("a PATH without cargo fails the check and names it", () => {
    const ran = runCheckWith(place(sound), pathWithout("cargo"), "rust")
    expect(ran.code).toBe(1)
    expect(ran.text.toLowerCase()).toContain("cargo")
  }, 300_000)
})
