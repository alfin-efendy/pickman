// Throwaway clones of the repository, for the tests of `bun run release`. A clone holds the files as
// they stand here, committed or not, on a `main` of its own. Its origin is a bare copy that takes
// every push, so a push would show there. Its check is a stub: the real one starts these tests.

import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { delimiter, dirname, join } from "node:path"

import { ROOT, runIn } from "../../check/sandbox"
import type { Ran } from "../../check/sandbox"

/** Ends with the code of `CHECK_ENDS_WITH`, and leaves a file where `CHECK_LEAVES` says. */
const CHECK = `import { writeFileSync } from "node:fs"

console.log("the stub of the check ran")
const left = process.env["CHECK_LEAVES"]
if (left) writeFileSync(left, "left by the check")
process.exit(Number(process.env["CHECK_ENDS_WITH"] ?? 0))
`

const places: string[] = []

/** A folder that `removeClones` removes. */
export function temporary(name: string): string {
  const place = mkdtempSync(join(tmpdir(), `pickman-${name}-`))
  places.push(place)
  return place
}

export function removeClones(): void {
  origin = undefined
  for (const place of places.splice(0)) rmSync(place, { recursive: true, force: true })
}

/** git in a folder, which has to end with 0. */
export function git(place: string, ...args: string[]): string {
  const ran = runIn(place, ["git", ...args])
  if (ran.code !== 0) throw new Error(`git ${args.join(" ")} ended with ${ran.code}: ${ran.text}`)
  return ran.out.trim()
}

export function write(place: string, path: string, content: string): void {
  const file = join(place, ...path.split("/"))
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
}

const filesOf = (place: string) =>
  git(place, "ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0").filter(Boolean)

const signed = (place: string) => {
  git(place, "config", "user.name", "Trial")
  git(place, "config", "user.email", "trial@example.invalid")
}

let origin: string | undefined

/** The bare copy that every clone comes from, made once. */
function bare(): string {
  if (origin !== undefined) return origin
  const source = temporary("release-source")
  for (const path of filesOf(ROOT)) {
    // A file that is removed here stands in the index of git until somebody commits.
    if (existsSync(join(ROOT, path))) cpSync(join(ROOT, path), join(source, path))
  }
  write(source, "tools/check/index.ts", CHECK)
  git(source, "init", "--quiet", "--initial-branch=main")
  signed(source)
  git(source, "add", "--all")
  git(source, "commit", "--quiet", "--message=the files as they stand")
  origin = join(temporary("release-origin"), "pickman.git")
  git(source, "clone", "--quiet", "--bare", source, origin)
  return origin
}

/** A clone on `main`, with these files changed and committed. */
export function clone(changed: Record<string, (text: string) => string> = {}): string {
  const place = join(temporary("release"), "pickman")
  git(ROOT, "clone", "--quiet", bare(), place)
  signed(place)
  // Without a slash behind it, because git takes the link below for a file.
  write(place, ".git/info/exclude", "node_modules\n")
  symlinkSync(join(ROOT, "node_modules"), join(place, "node_modules"), "junction")
  for (const [path, change] of Object.entries(changed)) {
    write(place, path, change(readFileSync(join(place, path), "utf8")))
  }
  if (Object.keys(changed).length > 0) git(place, "commit", "--quiet", "--all", "--message=a change")
  return place
}

const refsOf = (place: string) => git(place, "for-each-ref", "--format=%(refname) %(objectname)").split("\n")

/** What the origin of a clone holds. */
export const pushed = (place: string) => refsOf(git(place, "remote", "get-url", "origin"))

/** Everything that a release may change: the branch, the refs, the index, every file and `build/`. */
export const stateOf = (place: string) => ({
  head: readFileSync(join(place, ".git", "HEAD"), "utf8"),
  refs: refsOf(place),
  status: git(place, "status", "--porcelain"),
  build: existsSync(join(place, "build")) ? readdirSync(join(place, "build")) : [],
  files: filesOf(place).map((path) => `${path} ${Bun.hash(readFileSync(join(place, path)))}`),
})

export const release = (place: string, args: string[], env: Record<string, string> = {}): Ran =>
  runIn(place, ["bun", "run", "release", ...args], { ...(process.env as Record<string, string>), ...env })

/**
 * An environment with a git of its own in front. It writes down what it is asked for, and refuses a
 * word or the call with that number, counted from 1.
 */
export function gitThat(refuses: { word?: string; call?: number }) {
  const folder = temporary("release-git")
  const log = join(folder, "log.txt")
  const real = Bun.which("git")
  if (real === null) throw new Error("git is not on the PATH")
  writeFileSync(log, "")
  writeFileSync(
    join(folder, "git.ts"),
    `import { appendFileSync, readFileSync } from "node:fs"

const args = process.argv.slice(2)
appendFileSync(${JSON.stringify(log)}, args.join(" ") + "\\n")
const call = readFileSync(${JSON.stringify(log)}, "utf8").split("\\n").length - 1
if (args.includes(${JSON.stringify(refuses.word)}) || call === ${refuses.call}) {
  console.error("this git refuses " + args[0])
  process.exit(1)
}
const ran = Bun.spawnSync([${JSON.stringify(real)}, ...args], { stdio: ["inherit", "inherit", "inherit"] })
process.exit(ran.exitCode)
`,
  )
  writeFileSync(join(folder, "git.cmd"), `@"${process.execPath}" "%~dp0git.ts" %*\r\n`)
  writeFileSync(join(folder, "git"), `#!/bin/sh\nexec "${process.execPath}" "${folder}/git.ts" "$@"\n`)
  chmodSync(join(folder, "git"), 0o755)
  const path = Object.keys(process.env).find((name) => /^path$/i.test(name)) ?? "PATH"
  return {
    env: { [path]: `${folder}${delimiter}${process.env[path]}` },
    /** What it was asked for, one entry for each call. */
    asked: () => readFileSync(log, "utf8").split("\n").filter(Boolean),
  }
}
