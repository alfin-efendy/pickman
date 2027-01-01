import { afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { testNeeding } from "../needs"
import { pathWithout, removeSandboxes, runCheck, runCheckWith, sandbox, trialRust } from "../sandbox"

afterEach(removeSandboxes)

const testWithCargo = testNeeding("cargo")

const sound = "pub fn two() -> i32 {\n    2\n}\n"

/** clippy refuses this: the kit denies unwrap outside tests. */
const unwrapping = "pub fn two(value: Option<i32>) -> i32 {\n    value.unwrap()\n}\n"

/** The compiler itself refuses this one. */
const broken = 'pub fn two() -> i32 {\n    "two"\n}\n'

/** Two warnings and no error: one of the compiler, one of clippy. */
const warned = `${sound}\nfn never_called() -> i32 {\n    return 3;\n}\n`

const place = (source: string, write: Record<string, string> = {}) =>
  sandbox({ checks: ["42-rust-clippy.ts"], write: { ...trialRust(source), ...write }, git: true })

/** A file that nobody added to git, in a copy that stands already. */
function loose(where: string, path: string, text: string): void {
  const file = join(where, ...path.split("/"))
  mkdirSync(join(file, ".."), { recursive: true })
  writeFileSync(file, text)
}

describe("the check with cargo clippy", () => {
  testWithCargo(
    "passes while clippy finds nothing",
    () => {
      const ran = runCheck(place(sound), "rust")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    300_000,
  )

  testWithCargo(
    "a denied unwrap fails the check and names the file and the lint",
    () => {
      const ran = runCheck(place(unwrapping), "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("src/lib.rs")
      expect(ran.text).toContain("unwrap")
    },
    300_000,
  )

  testWithCargo(
    "a warning fails the check as an error does, one of the compiler and one of clippy",
    () => {
      const ran = runCheck(place(warned), "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain(
        "rust/crates/trial/src/lib.rs:5:4: warning: function `never_called` is never used",
      )
      expect(ran.text).toContain("rust/crates/trial/src/lib.rs:6:5: warning: unneeded `return` statement")
      expect(ran.text).toContain("2 failures in")
    },
    300_000,
  )

  testWithCargo(
    "a warning in one crate hides none in a crate that builds on it",
    () => {
      const base = trialRust(warned)
      const manifest = base["rust/crates/trial/Cargo.toml"]!
      const ran = runCheck(
        place(warned, {
          "rust/Cargo.toml": base["rust/Cargo.toml"]!.replace(
            '"crates/trial"',
            '"crates/trial", "crates/upper"',
          ),
          "rust/crates/upper/Cargo.toml": `${manifest.replace('"trial"', '"upper"')}\n[dependencies]\ntrial = { path = "../trial" }\n`,
          "rust/crates/upper/src/lib.rs":
            "pub fn four() -> i32 {\n    trial::two() * 2\n}\n\nfn nor_this() {}\n",
        }),
        "rust",
      )
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("rust/crates/trial/src/lib.rs:5:4")
      expect(ran.text).toContain(
        "rust/crates/upper/src/lib.rs:5:4: warning: function `nor_this` is never used",
      )
    },
    300_000,
  )

  testWithCargo(
    "Rust that does not compile fails the check as well",
    () => {
      const ran = runCheck(place(broken), "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("src/lib.rs")
      expect(ran.text).not.toContain("no failure")
    },
    300_000,
  )

  testWithCargo(
    "a type error in a file that git does not track is a note that names the file",
    () => {
      const where = place(sound)
      loose(where, "rust/crates/trial/examples/loose.rs", 'fn main() {\n    let _two: i32 = "two";\n}\n')
      const ran = runCheck(where, "rust")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      expect(ran.text).toMatch(/note {2}rust\/crates\/trial\/examples\/loose\.rs.*git does not track/)
    },
    300_000,
  )

  testWithCargo(
    "a library that a loose file keeps from compiling stays a failure: nothing above it was read",
    () => {
      const where = place(`mod loose;\n\n${sound}`)
      loose(where, "rust/crates/trial/src/loose.rs", 'pub const TWO: i32 = "two";\n')
      const ran = runCheck(where, "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("could not compile `trial` (lib)")
      expect(ran.text).toMatch(/note {2}rust\/crates\/trial\/src\/loose\.rs/)
    },
    300_000,
  )

  testWithCargo(
    "settings of clippy that it cannot read fail the check, with their file and what is wrong in it",
    () => {
      const ran = runCheck(place(sound, { "rust/clippy.toml": "no-such-setting = true\n" }), "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("rust/clippy.toml:1:1: error: unknown field name")
      expect(ran.text).toContain("1 failure in")
    },
    300_000,
  )

  testWithCargo(
    "cargo that gives up before it reads a file fails the check, and says why",
    () => {
      const manifest = trialRust(sound)["rust/crates/trial/Cargo.toml"]!
      const missing = '\n[dependencies]\nnowhere = { path = "../nowhere" }\n'
      const ran = runCheck(place(sound, { "rust/crates/trial/Cargo.toml": `${manifest}${missing}` }), "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("failed to load manifest for dependency `nowhere`")
      expect(ran.text).toContain("1 failure in")
    },
    300_000,
  )

  test("a PATH without cargo fails the check and names it", () => {
    const ran = runCheckWith(place(sound), pathWithout("cargo"), "rust")
    expect(ran.code).toBe(1)
    expect(ran.text.toLowerCase()).toContain("cargo")
  }, 300_000)
})

/**
 * A function of a cognitive complexity of `score`, as clippy counts it: one for each `if` that stands
 * beside the others.
 */
const branches = (name: string, score: number) =>
  [
    `pub fn ${name}(value: i32) -> i32 {`,
    "    let mut sum = 0;",
    // The function itself counts one.
    ...Array.from(
      { length: score - 1 },
      (_, at) => `    if value > ${at} {\n        sum += ${at + 1};\n    }`,
    ),
    "    sum",
    "}",
    "",
  ].join("\n")

/** A function marked `#[test]` of a cognitive complexity of `score`, counted as above. */
const testing = (name: string, score: number) =>
  [
    "#[test]",
    `fn ${name}() {`,
    "    let value = std::hint::black_box(3);",
    "    let mut sum = 0;",
    ...Array.from(
      { length: score - 1 },
      (_, at) => `    if value > ${at} {\n        sum += ${at + 1};\n    }`,
    ),
    "    std::hint::black_box(sum);",
    "}",
    "",
  ].join("\n")

const inTests = (source: string) => `${sound}\n#[cfg(test)]\nmod tests {\n${source}}\n`

/** The checks of a copy with the file of a test, which clippy reads. */
const withTest = (source: string, test: string) =>
  sandbox({ checks: ["42-rust-clippy.ts"], write: trialRust(source, { test }), git: true })

describe("a function that is too complex", () => {
  testWithCargo(
    "of 16 fails and is named, in the product code and in the file of a test, and one of 15 passes",
    () => {
      const test = `${branches("counts", 16)}\n#[test]\nfn sums() {\n    assert!(counts(3) > 0);\n}\n`
      const source = `${branches("allowed", 15)}\n${branches("refused", 16)}`
      const ran = runCheck(withTest(source, test), "rust")
      expect(ran.code).toBe(1)
      // The function of 15 takes 46 lines and an empty one, so the refused one begins on line 48.
      expect(ran.text).toContain("rust/crates/trial/src/lib.rs:48:8")
      expect(ran.text).toContain("rust/crates/trial/tests/it/main.rs:1:8")
      expect(ran.text.match(/cognitive complexity of \(16\/15\)/g)).toHaveLength(2)
      expect(ran.text).toContain("2 failures in")
    },
    300_000,
  )

  testWithCargo(
    "is found in the body of a test too, beside the code and in the file of a test",
    () => {
      const test = `${testing("allowed", 15)}\n${testing("refused", 16)}`
      const ran = runCheck(withTest(inTests(testing("refused_too", 16)), test), "rust")
      expect(ran.code).toBe(1)
      // The test of 15 takes 48 lines and an empty one; `fn` stands below `#[test]`.
      expect(ran.text).toContain("rust/crates/trial/tests/it/main.rs:51:4")
      expect(ran.text).toContain("rust/crates/trial/src/lib.rs:8:4")
      expect(ran.text.match(/cognitive complexity of \(16\/15\)/g)).toHaveLength(2)
      expect(ran.text).toContain("2 failures in")
    },
    300_000,
  )

  testWithCargo(
    "is found in the body of a test that was mended or added since the last run",
    () => {
      const where = withTest(sound, testing("sums", 16))
      const code = () => runCheck(where, "rust").code
      const file = "rust/crates/trial/tests/it/main.rs"
      expect(code()).toBe(1)
      loose(where, file, testing("sums", 15))
      expect(code()).toBe(0)
      loose(where, file, testing("sums", 16))
      expect(code()).toBe(1)
    },
    300_000,
  )

  testWithCargo(
    "is looked for also after a module has moved to another file",
    () => {
      const where = place(`mod moved;\n\n${sound}`)
      const code = () => runCheck(where, "rust").code
      loose(where, "rust/crates/trial/src/moved.rs", "")
      expect(code()).toBe(0)
      rmSync(join(where, "rust", "crates", "trial", "src", "moved.rs"))
      loose(where, "rust/crates/trial/src/moved/mod.rs", "")
      // Cargo reads a crate again only when a file that it read has changed.
      loose(where, "rust/crates/trial/src/lib.rs", `mod moved;\n${sound}`)
      expect(code()).toBe(0)
    },
    300_000,
  )

  testWithCargo(
    "is looked for also where the code takes in a file of design/",
    () => {
      const source = `pub const WORDS: &str = include_str!("../../../../design/words.json");\n\n${sound}`
      const ran = runCheck(place(source, { "design/words.json": "{}\n" }), "rust")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    300_000,
  )
})
