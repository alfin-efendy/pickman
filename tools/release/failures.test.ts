// What `bun run release` does when it may not start, and when a step of it fails: nothing that stays.
// And what it does when it cannot tidy up after itself: say so, and nothing else.

import { afterAll, describe, expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { SLOW } from "../check/slow"
import { MARK } from "./release"
import {
  NEXT as VERSION,
  PRESENT,
  builtIn,
  change,
  cleanClone,
  clone,
  git,
  gitBesideAProgram,
  gitThatRefuses,
  release,
  removeClones,
  stateOf,
  write,
} from "./test/clone"

afterAll(removeClones, SLOW)

/** Runs the command where it has to fail, and holds it to its promise that nothing changes. */
function fails(place: string, args: string[], env: Record<string, string> = {}) {
  const before = stateOf(place)
  const { code, err, out } = release(place, args, env)
  expect({ code, err, state: stateOf(place) }).toMatchObject({ state: before })
  return { code, err, checked: out.includes("the stub of the check ran") }
}

describe("bun run release changes nothing and names the reason", () => {
  test(
    "on another branch than main",
    () => {
      const place = cleanClone()
      git(place, "switch", "--quiet", "--force-create", "other")
      const ran = fails(place, [VERSION])
      expect(ran).toMatchObject({ code: 1, checked: false })
      expect(ran.err).toContain("a release starts on main, and this is other")
    },
    SLOW,
  )

  test.each([
    ["changed", "web/svelte/src/theme/index.ts"],
    ["new", "web/svelte/src/new/index.ts"],
  ])(
    "beside a file that is %s",
    (_, path) => {
      const place = cleanClone()
      write(place, path, "")
      const ran = fails(place, [VERSION])
      expect(ran).toMatchObject({ code: 1, checked: false })
      expect(ran.err).toContain(`this is not: ${path}`)
      expect(ran.err).not.toContain("git checkout")
    },
    SLOW,
  )

  // Without a word, the change would be in the commit and in the package, or lost when main moves on.
  test.each([
    ["skip-worktree", "web/svelte/src/theme/index.ts"],
    ["assume-unchanged", "package.json"],
  ])(
    "beside a change that git update-index --%s hides, and how to see it",
    (flag, path) => {
      const place = clone()
      git(place, "update-index", `--${flag}`, path)
      write(place, path, `${readFileSync(join(place, path), "utf8")}\n`)
      expect(git(place, "status", "--porcelain")).toBe("")
      const ran = fails(place, [VERSION])
      expect(ran).toMatchObject({ code: 1, checked: false })
      expect(ran.err).toContain(`git looks for no change in ${path}`)
      // The command that it names, as it stands there.
      const [, see = ""] = /`git (update-index [^`]+)`/.exec(ran.err) ?? []
      git(place, ...see.split(" "))
      expect(git(place, "status", "--porcelain")).toBe(`M ${path}`)
    },
    SLOW,
  )

  test(
    "beside the versions of a release that was stopped, and how to take them back",
    () => {
      const place = cleanClone()
      // It leaves what a stop between the files and main leaves: the versions, and nothing else.
      release(place, [VERSION], gitThatRefuses(["update-ref", 1], ["checkout", 2]).env)
      expect(git(place, "diff", "--cached", "--name-only").split("\n")).toContain("web/svelte/package.json")
      const ran = fails(place, [VERSION])
      expect(ran).toMatchObject({ code: 1, checked: false })
      expect(ran.err).toContain("this is not: bun.lock, flutter/gallery/pubspec.lock, ")
      expect(ran.err).not.toContain(`the packages carry ${VERSION}`)
      // The command that it names, as it stands there.
      const [, back = ""] = /`git (checkout [^`]+)`/.exec(ran.err) ?? []
      git(place, ...back.split(" "))
      expect(git(place, "status", "--porcelain")).toBe("")
      expect(git(place, "diff", "origin/main")).toBe("")
    },
    SLOW,
  )

  test(
    "when the check is red",
    () => {
      const ran = fails(cleanClone(), [VERSION], { CHECK_ENDS_WITH: "1" })
      expect(ran).toMatchObject({ code: 1, checked: true })
      expect(ran.err).toContain("the check is red")
    },
    SLOW,
  )

  test.each([`v${VERSION}`, `svelte-v${VERSION}`])(
    "when the tag %s exists",
    (tag) => {
      const place = cleanClone()
      git(place, "tag", tag)
      const ran = fails(place, [VERSION])
      expect(ran).toMatchObject({ code: 1, checked: false })
      expect(ran.err).toContain(`the tag ${tag} exists already`)
    },
    SLOW,
  )

  test.each<[string, string[], string]>([
    ["no version at all", [], '"" is no version'],
    ["a text that is no version", ["next"], '"next" is no version'],
    ["two versions", [VERSION, "0.0.2"], "0.0.2 is too much"],
  ])(
    "for %s",
    (_, args, reason) => {
      const ran = fails(cleanClone(), args)
      expect(ran).toMatchObject({ code: 2, checked: false })
      expect(ran.err).toContain(reason)
    },
    SLOW,
  )

  test.each([
    ["0.0.9", "0.1.0"],
    ["0.9.0", "0.10.0"],
    ["0.1.0-try", "0.1.0"],
    ["0.1.0", "0.1.0"],
  ])(
    "for %s when the packages carry %s",
    (version, present) => {
      const place = cleanClone()
      change(place, "package.json", (text) =>
        text.replace(`"version": "${PRESENT}"`, `"version": "${present}"`),
      )
      const ran = fails(place, [version])
      expect(ran).toMatchObject({ code: 1, checked: false })
      expect(ran.err).toContain(`the packages carry ${present} already`)
    },
    SLOW,
  )

  test(
    "when somebody works in the checkout while the check runs",
    () => {
      const place = cleanClone()
      const before = stateOf(place)
      const ran = release(place, [VERSION], { CHECK_LEAVES: join(place, "web", "left.txt") })
      expect({ code: ran.code, err: ran.err }).toMatchObject({ code: 1 })
      expect(ran.err).toContain("this is not: web/left.txt")
      const { refs, files } = stateOf(place)
      expect(refs).toEqual(before.refs)
      expect(files.filter((file) => !file.startsWith("web/left.txt "))).toEqual(before.files)
    },
    SLOW,
  )
})

describe("bun run release takes everything back when a step fails", () => {
  test(
    "the versions, when one package carries another than the rest",
    () => {
      const place = cleanClone()
      change(place, "rust/Cargo.toml", (text) =>
        text.replace(`tokens", version = "${PRESENT}"`, 'tokens", version = "0.0.7"'),
      )
      const ran = fails(place, [VERSION])
      expect(ran.code).toBe(1)
      expect(ran.err).toContain("rust/Cargo.toml carries 0.0.7")
    },
    SLOW,
  )

  test.each<[string, string, (text: string) => string]>([
    ["a script", "web/svelte/src/theme/index.ts", (text) => `${text}export const = 1\n`],
    ["a component", "web/svelte/src/theme/icon.svelte", (text) => `${text}{#if}\n`],
    [
      "an export that leads nowhere",
      "web/svelte/package.json",
      (text) => text.replace("/tokens/fonts.css", "/tokens/letters.css"),
    ],
  ])(
    "the build of the Svelte package, when %s breaks it",
    (_, path, breaks) => {
      const place = cleanClone()
      change(place, path, breaks)
      const ran = fails(place, [VERSION])
      expect(ran.code).toBe(1)
      expect(ran.err).toContain("the Svelte package cannot be built")
    },
    SLOW,
  )

  test.each<[string, string, number]>([
    ["the commit of the versions", "commit-tree", 1],
    ["the commit of the built Svelte package", "commit-tree", 2],
    ["the versions in the files", "checkout", 1],
    ["main and the two tags", "update-ref", 1],
  ])(
    "%s, when git fails",
    (_, word, time) => {
      const ran = fails(cleanClone(), [VERSION], gitThatRefuses([word, time]).env)
      expect(ran).toMatchObject({ code: 1, checked: true })
      expect(ran.err).toContain(`git ${word} ended with 1: this git refuses ${word}`)
    },
    SLOW,
  )

  test(
    "or names the files that it could not take back",
    () => {
      const place = cleanClone()
      const { refs } = stateOf(place)
      const ran = release(place, [VERSION], gitThatRefuses(["update-ref", 1], ["checkout", 2]).env)
      expect(ran.code).toBe(1)
      expect(ran.err).toContain("git update-ref ended with 1: this git refuses update-ref")
      expect(ran.err).toContain("these files are not as before: bun.lock, flutter/gallery/pubspec.lock, ")
      expect(stateOf(place).refs).toEqual(refs)
    },
    SLOW,
  )
})

test(
  "bun run release removes what a release that was stopped left in build/, and nothing else there",
  () => {
    const place = cleanClone()
    // Two that were stopped, and folders of the user, one with as many letters as those have.
    const mine = ["release-assets", "release-notes", "pictures"]
    for (const folder of ["release-9aZnfC", "release-qDrkpf", ...mine]) {
      write(place, `build/${folder}/svelte/package.json`, "{}")
    }
    for (const folder of ["release-9aZnfC", "release-qDrkpf"]) write(place, `build/${folder}/${MARK}`, "")
    write(place, "build/release-letter", "")
    const { code, err } = release(place, [VERSION])
    expect({ code, err }).toMatchObject({ code: 0 })
    expect(builtIn(place).sort()).toEqual(["pictures", "release-assets", "release-letter", "release-notes"])
  },
  SLOW,
)

describe("bun run release, when another program is in the folder that it built in,", () => {
  const onWindows = test.skipIf(process.platform !== "win32")

  onWindows(
    "names the folder that stays, and still ends with 0 and the line that pushes",
    () => {
      const place = cleanClone()
      const { env, leave } = gitBesideAProgram(place, 60_000)
      try {
        const ran = release(place, [VERSION], env)
        expect({ code: ran.code, err: ran.err }).toMatchObject({ code: 0 })
        const [folder] = builtIn(place)
        const lines = ran.out.trimEnd().split("\n")
        expect(lines.at(-1)).toStartWith("git push ")
        expect(lines.findIndex((line) => line.includes(`build/${folder} stays`))).toBeWithin(
          0,
          lines.length - 2,
        )
        expect(git(place, "tag").split("\n")).toEqual([`svelte-v${VERSION}`, `v${VERSION}`])
        expect(git(place, "rev-list", "--count", "origin/main..main")).toBe("1")
      } finally {
        leave()
      }
      // The next release knows it again and removes it.
      const next = release(place, ["0.0.2"])
      expect({ code: next.code, err: next.err }).toMatchObject({ code: 0 })
      expect(builtIn(place)).toEqual([])
    },
    SLOW,
  )

  onWindows(
    "names the folder that stays, and as the reason still the step that failed",
    () => {
      const place = cleanClone()
      const { build: _, ...before } = stateOf(place)
      const { env, leave } = gitBesideAProgram(place, 60_000, ["update-ref", 1])
      try {
        const ran = release(place, [VERSION], env)
        expect(ran.code).toBe(1)
        expect(ran.err).toContain(`bun run release ${VERSION}: git update-ref ended with 1: this git refuses`)
        expect(ran.out).toContain(`build/${builtIn(place)[0]} stays`)
        expect(stateOf(place)).toMatchObject(before)
      } finally {
        leave()
      }
    },
    SLOW,
  )

  onWindows(
    "waits a moment for it to leave",
    () => {
      const place = cleanClone()
      const { env, leave } = gitBesideAProgram(place, 700)
      try {
        const ran = release(place, [VERSION], env)
        expect({ code: ran.code, err: ran.err }).toMatchObject({ code: 0 })
        expect(ran.out).not.toContain(" stays")
        expect(builtIn(place)).toEqual([])
      } finally {
        leave()
      }
    },
    SLOW,
  )
})
