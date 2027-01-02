import { afterEach, describe, expect, test } from "bun:test"
import { existsSync } from "node:fs"
import { join } from "node:path"

import { testNeeding } from "../needs"
import { pathWithout, removeSandboxes, runCheck, runCheckWith, said, sandbox, trialRust } from "../sandbox"
import { start } from "../tool"
import type { Share } from "../types"
import { cargoTests, fromCargoBuild, fromCargoTest, workspaceCrates } from "./43-rust-tests"

afterEach(removeSandboxes)

const testWithCargo = testNeeding("cargo")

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

const place = (write: Record<string, string>) => sandbox({ checks: ["43-rust-tests.ts"], write, git: true })

/** The trial workspace with a second crate beside the first, each with tests of its own. */
function twoCrates(first: string, second: string): Record<string, string> {
  const base = trialRust(source, { test: first })
  return {
    ...base,
    "rust/Cargo.toml": base["rust/Cargo.toml"]!.replace('"crates/trial"', '"crates/trial", "crates/other"'),
    "rust/crates/other/Cargo.toml": base["rust/crates/trial/Cargo.toml"]!.replace('"trial"', '"other"'),
    "rust/crates/other/src/lib.rs": source,
    "rust/crates/other/tests/it/main.rs": second,
  }
}

describe("the check for the tests of Rust", () => {
  testWithCargo(
    "passes while every test of the workspace passes",
    () => {
      const ran = runCheck(place(trialRust(source, { test: passing })), "rust")
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
    },
    300_000,
  )

  testWithCargo(
    "a failing test fails the check, and names the test, its crate and its file",
    () => {
      const ran = runCheck(place(trialRust(source, { test: failing })), "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("rust/crates/trial/tests/it/main.rs:5:5: the test two_is_three")
    },
    300_000,
  )

  testWithCargo(
    "a failing doc test fails the check, and names the file and the line it stands at",
    () => {
      const documented = `/// \`\`\`\n/// assert_eq!(trial::two(), 3);\n/// \`\`\`\n${source}`
      const ran = runCheck(place(trialRust(documented)), "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("rust/crates/trial/src/lib.rs:1: the doc test of two fails")
    },
    300_000,
  )

  testWithCargo(
    "failing tests in two crates are both named, each with its crate",
    () => {
      const second = failing.replace("two_is_three", "two_is_four").replaceAll("trial::", "other::")
      const ran = runCheck(place(twoCrates(failing, second)), "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("rust/crates/trial/tests/it/main.rs:5:5: the test two_is_three")
      expect(ran.text).toContain("rust/crates/other/tests/it/main.rs:5:5: the test two_is_four")
      expect(ran.text).toContain("2 failures in")
    },
    300_000,
  )

  testWithCargo(
    "tests that break down fail the check beside a test that fails, with their file",
    () => {
      const second = "#[test]\nfn boom() {\n    std::process::abort()\n}\n"
      const ran = runCheck(place(twoCrates(failing, second)), "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("the test two_is_three")
      expect(ran.text).toContain("rust/crates/other/tests/it/main.rs: the tests of this file broke down")
    },
    300_000,
  )

  testWithCargo(
    "tests that do not compile fail the check by their name, beside a doc test that fails",
    () => {
      const where = place({
        ...twoCrates(passing, '#[test]\nfn no() {\n    let _two: i32 = "two";\n}\n'),
        "rust/crates/trial/src/lib.rs": `/// \`\`\`\n/// assert_eq!(trial::two(), 3);\n/// \`\`\`\n${source}`,
      })
      const ran = runCheck(where, "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain('cargo test: could not compile `other` (test "it") due to 1 previous error')
      expect(ran.text).toContain("rust/crates/trial/src/lib.rs:1: the doc test of two fails")
      expect(ran.text).toContain("2 failures in")
    },
    300_000,
  )

  testWithCargo(
    "tests that cannot be linked fail the check with what the linker misses: clippy links nothing",
    () => {
      const script = 'fn main() {\n    println!("cargo::rustc-link-lib=nobody_has_this");\n}\n'
      const ran = runCheck(place({ ...trialRust(source), "rust/crates/trial/build.rs": script }), "rust")
      expect(ran.code).toBe(1)
      expect(ran.text).toMatch(/could not compile `trial` \(lib test\).*nobody_has_this/)
    },
    300_000,
  )

  testWithCargo(
    "an error that only the build of a test meets is named with its file, not that of the macro in it",
    () => {
      const half = [
        "pub const fn half<const N: usize>() -> usize {",
        "    const {",
        '        assert!(N % 2 == 0, "N is odd");',
        "        N / 2",
        "    }",
        "}",
        "",
      ].join("\n")
      const test = "#[test]\nfn halves() {\n    assert_eq!(trial::half::<3>(), 1);\n}\n"
      const ran = runCheck(place(trialRust(half, { test })), "rust")
      expect(ran.code).toBe(1)
      // rustc gives the line where the function begins for the caller of a macro.
      expect(ran.text).toMatch(
        /could not compile `trial` \(test "it"\).*: rust\/crates\/trial\/src\/lib\.rs:1: .*N is odd/,
      )
      expect(ran.text).toContain("1 failure in")
    },
    300_000,
  )

  test("what an earlier run wrote of the cases and the sweeps is gone, also when no test can run", () => {
    const old = ["build/cases/egui/spinner.json", "build/sweeps/egui/rest.json"]
    const where = place({ ...trialRust(source), ...Object.fromEntries(old.map((file) => [file, "{}"])) })
    runCheckWith(where, pathWithout("cargo"), "rust")
    expect(old.filter((file) => existsSync(join(where, file)))).toEqual([])
  }, 300_000)

  test("a PATH without cargo fails the check and names it", () => {
    const ran = runCheckWith(place(trialRust(source)), pathWithout("cargo"), "rust")
    expect(ran.code).toBe(1)
    expect(ran.text).toContain("cargo is not on the PATH")
  }, 300_000)
})

/** Every test that Cargo lists for the whole run or for one share of it, those in the documentation too. */
function listed(where: string, share?: Share): string[] {
  return cargoTests(workspaceCrates(where).crates, share)
    .flatMap((command) => {
      const ran = start([...command, "--", "--list"], { cwd: join(where, "rust") })
      expect({ code: ran.code, text: ran.text }).toMatchObject({ code: 0 })
      return [...ran.out.matchAll(/^(.+): test\r?$/gm)].map((line) => line[1]!)
    })
    .sort()
}

const SWEEPS = [
  "every_page_comes_to_rest",
  "every_page_holds_at_twice_the_size",
  "every_page_that_opens_leaves_nothing_behind",
]

/** Tests of these names, which pass. */
const named = (...names: string[]) => names.map((name) => `#[test]\nfn ${name}() {}\n`).join("\n")

/**
 * The trial workspace with three crates: one with a unit, an integration and a doc test, one that holds the
 * sweeps as the gallery does, and one that is a program alone, without a library.
 */
function threeCrates(): Record<string, string> {
  const documented = `/// \`\`\`\n/// assert_eq!(trial::two(), 2);\n/// \`\`\`\n${source}`
  const unit = `\n#[cfg(test)]\nmod tests {\n    #[test]\n    fn a_unit_of_trial() {}\n}\n`
  const base = trialRust(documented + unit, { test: passing })
  const manifest = (name: string) => base["rust/crates/trial/Cargo.toml"]!.replace('"trial"', `"${name}"`)
  return {
    ...base,
    "rust/Cargo.toml": base["rust/Cargo.toml"]!.replace(
      '"crates/trial"',
      '"crates/trial", "crates/gallery", "crates/tool"',
    ),
    "rust/crates/gallery/Cargo.toml": manifest("gallery"),
    "rust/crates/gallery/src/lib.rs": source,
    "rust/crates/gallery/tests/it/main.rs": named(...SWEEPS),
    "rust/crates/tool/Cargo.toml": manifest("tool"),
    "rust/crates/tool/src/main.rs": `fn main() {}\n\n${named("a_unit_of_the_tool")}`,
  }
}

describe("the shares of the tests of Rust", () => {
  testWithCargo(
    "hold together every test that the whole run holds, none twice, and each sweep in one of them",
    () => {
      const where = place(threeCrates())
      const whole = listed(where)
      expect(whole).toEqual(
        [
          ...SWEEPS,
          "a_unit_of_the_tool",
          "crates/trial/src/lib.rs - two (line 1)",
          "tests::a_unit_of_trial",
          "two_is_two",
        ].sort(),
      )
      const shares = [1, 2].map((index) => listed(where, { index, count: 2 }))
      for (const share of shares) expect(share.length).toBeLessThan(whole.length)
      expect(shares.flat().sort()).toEqual(whole)
      // All sweeps are tests of one program, so one share holds them all.
      expect(shares.map((share) => share.filter((name) => SWEEPS.includes(name)).length).sort()).toEqual([
        0, 3,
      ])
    },
    300_000,
  )

  const share = (where: string, of: string) => runCheck(where, "--only", "43-rust-tests", "--shard", of)

  testWithCargo(
    "the share that needs a crate that does not compile fails and names the error, and the other passes",
    () => {
      // By their names, "other" is dealt to the first share and "trial" to the second.
      const where = place({
        ...twoCrates(passing, ""),
        "rust/crates/other/src/lib.rs": 'pub fn two() -> i32 {\n    "two"\n}\n',
      })
      const [first, second] = [share(where, "1/2"), share(where, "2/2")]
      expect(first.code).toBe(1)
      expect(first.text).toMatch(
        /could not compile `other` .*rust\/crates\/other\/src\/lib\.rs:2:5: mismatched types/,
      )
      expect({ code: second.code, text: second.text }).toMatchObject({ code: 0 })
    },
    300_000,
  )

  testWithCargo(
    "the share that holds a failing test fails with its crate and its file, and the other passes",
    () => {
      const second = failing.replace("two_is_three", "two_is_four").replaceAll("trial::", "other::")
      const where = place(twoCrates(passing, second))
      const [first, other] = [share(where, "1/2"), share(where, "2/2")]
      expect(first.code).toBe(1)
      expect(first.text).toContain(
        "rust/crates/other/tests/it/main.rs:5:5: the test two_is_four of other fails",
      )
      expect({ code: other.code, text: other.text }).toMatchObject({ code: 0 })
    },
    300_000,
  )

  testWithCargo(
    "a share of a program without a library passes, and one without a crate passes with a note",
    () => {
      const where = place(threeCrates())
      // By their names: gallery, tool, trial. So the second of three shares holds the program alone.
      const program = share(where, "2/3")
      expect({ code: program.code, text: program.text }).toMatchObject({ code: 0 })
      expect(program.text).not.toContain("has no crate")
      const idle = share(where, "4/4")
      expect({ code: idle.code, text: idle.text }).toMatchObject({ code: 0 })
      expect(idle.text).toContain("note  share 4 of 4 has no crate")
    },
    300_000,
  )

  testWithCargo(
    "a share of a workspace that Cargo cannot read fails and says why",
    () => {
      const where = place({ ...trialRust(source), "rust/Cargo.toml": "[workspace\n" })
      const ran = share(where, "2/2")
      expect(ran.code).toBe(1)
      expect(ran.text).toContain("cargo metadata ended with 101")
    },
    300_000,
  )
})

describe("what cargo test writes of what it cannot build", () => {
  test("is read as Linux writes it: each target with the errors above it", () => {
    const text = [
      "   Compiling pickman-gallery v0.0.0 (/home/somebody/pickman/rust/gallery)",
      "error: linking with `cc` failed: exit status: 1",
      "  |",
      '  = note:  "cc" "-m64" "/tmp/rustcX/symbols.o" "-lxcb" "-o" "/home/somebody/pickman/rust/target/debug/deps/gallery"',
      "  = note: some arguments are omitted. use `--verbose` to show all linker arguments",
      "  = note: /usr/bin/ld: cannot find -lxcb: No such file or directory",
      "          collect2: error: ld returned 1 exit status",
      "          ",
      "",
      "warning: unused variable: `one`",
      " --> crates/egui/src/lib.rs:9:9",
      "  |",
      "  = note: `#[warn(unused_variables)]` on by default",
      "",
      'error: could not compile `pickman-gallery` (bin "gallery" test) due to 1 previous error',
      "warning: build failed, waiting for other jobs to finish...",
      "error[E0308]: mismatched types",
      " --> crates/egui/tests/it/main.rs:3:21",
      "  |",
      '3 |     let _two: i32 = "two";',
      "  |               ---   ^^^^^ expected `i32`, found `&str`",
      "",
      "error[E0425]: cannot find value `three` in this scope",
      " --> crates/egui/tests/it/space.rs:7:5",
      "  |",
      "",
      'error: could not compile `pickman-egui` (test "it") due to 2 previous errors',
      "",
    ].join("\n")
    expect(fromCargoBuild(said(101, text), "/home/somebody/pickman")).toEqual([
      {
        what: 'could not compile `pickman-gallery` (bin "gallery" test) due to 1 previous error',
        why: "linking with `cc` failed: exit status: 1: /usr/bin/ld: cannot find -lxcb: No such file or directory",
      },
      {
        what: 'could not compile `pickman-egui` (test "it") due to 2 previous errors',
        why: "rust/crates/egui/tests/it/main.rs:3:21: mismatched types / rust/crates/egui/tests/it/space.rs:7:5: cannot find value `three` in this scope",
      },
    ])
  })
})

describe("what cargo test writes of a failing test", () => {
  const root = "/home/somebody/pickman"
  const crates = { "pickman-tokens": "rust/crates/tokens", "pickman-egui": "rust/crates/egui" }

  /** One test binary on Linux, with one failing test and what stands in its output. */
  const binary = (name: string, crate: string, target: string, output: string) =>
    [
      `     Running tests/it/main.rs (target/debug/deps/it-0123456789abcdef)`,
      "",
      "running 1 test",
      `test ${name} ... FAILED`,
      "",
      "failures:",
      "",
      `---- ${name} stdout ----`,
      ...output.split("\n"),
      "",
      "",
      "failures:",
      `    ${name}`,
      "",
      "test result: FAILED. 0 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s",
      "",
      `error: test failed, to rerun pass \`-p ${crate} --test ${target}\``,
      "",
    ].join("\n")

  test("is read as Linux writes it: the file and the line where the test gave up", () => {
    const panicked = "\nthread 'space::holds' (4211) panicked at crates/egui/tests/it/space.rs:9:13:\nno"
    expect(
      fromCargoTest(said(101, binary("space::holds", "pickman-egui", "it", panicked)), root, crates),
    ).toEqual([
      {
        place: "rust/crates/egui/tests/it/space.rs:9:13",
        reason: "the test space::holds of pickman-egui fails",
      },
    ])
  })

  test("a test that gives up in code of somebody else has the place of its own file", () => {
    const outside =
      "\nthread 'space::holds' (4211) panicked at /home/somebody/.cargo/registry/src/index/egui_kittest-0.38.0/src/lib.rs:5:1:\nno"
    expect(
      fromCargoTest(said(101, binary("space::holds", "pickman-egui", "it", outside)), root, crates),
    ).toEqual([
      { place: "rust/crates/egui/tests/it/main.rs", reason: "the test space::holds of pickman-egui fails" },
    ])
  })

  test("a test that returns an error has the place of its own file", () => {
    const text = binary("space::holds", "pickman-tokens", "it", 'Error: "no"')
    expect(fromCargoTest(said(101, text), root, crates)).toEqual([
      {
        place: "rust/crates/tokens/tests/it/main.rs",
        reason: "the test space::holds of pickman-tokens fails",
      },
    ])
  })

  test("a doc test is read as Linux writes it", () => {
    const name = "crates/tokens/src/space.rs - space::Space (line 12)"
    const text = [
      "   Doc-tests pickman_tokens",
      "",
      "running 1 test",
      `test ${name} ... FAILED`,
      "",
      "failures:",
      "",
      `---- ${name} stdout ----`,
      "Test executable failed (exit status: 101).",
      "",
      "thread 'main' (4211) panicked at /tmp/rustdoctest/doctest_bundle_2024.rs:6:1:",
      "no",
      "",
      "failures:",
      `    ${name}`,
      "",
      "test result: FAILED. 0 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s",
      "",
      "error: doctest failed, to rerun pass `-p pickman-tokens --doc`",
      "",
    ].join("\n")
    expect(fromCargoTest(said(101, text), root, crates)).toEqual([
      { place: "rust/crates/tokens/src/space.rs:12", reason: "the doc test of space::Space fails" },
    ])
  })
})
