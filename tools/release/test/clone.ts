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
import { pathToFileURL } from "node:url"

import { ROOT, runIn } from "../../check/sandbox"
import type { Ran } from "../../check/sandbox"
import { presentVersion } from "../version"

/** The version that the packages carry in a clone, and the one that a test releases. */
export const PRESENT = presentVersion(ROOT)
const [major, minor, patch] = PRESENT.split("-", 1).join().split(".").map(Number)
export const NEXT = `${major}.${minor}.${Number(patch) + 1}`

/** Ends with the code of `CHECK_ENDS_WITH`, and leaves a file where `CHECK_LEAVES` says. */
const CHECK = `import { writeFileSync } from "node:fs"

console.log("the stub of the check ran")
const left = process.env["CHECK_LEAVES"]
if (left) writeFileSync(left, "left by the check")
process.exit(Number(process.env["CHECK_ENDS_WITH"] ?? 0))
`

const places: string[] = []

/** The bare copy that every clone comes from, and the clone that most tests share. */
let origin: string | undefined
let shared: string | undefined

/** A folder that `removeClones` removes. */
export function temporary(name: string): string {
  const place = mkdtempSync(join(tmpdir(), `pickman-${name}-`))
  places.push(place)
  return place
}

export function removeClones(): void {
  origin = shared = undefined
  for (const place of places.splice(0)) rmSync(place, { recursive: true, force: true })
}

/**
 * Bun keeps a copy of each repository that it took a package from, and of the package. Nobody asks for
 * those of a clone again, and without this every run would leave 4 MB in the cache of the user.
 */
export function forgetInBun(place: string, tag: string): void {
  const cache = runIn(place, ["bun", "pm", "cache"]).out.trim()
  rmSync(join(cache, `@G@${git(place, "rev-parse", tag)}`), { recursive: true, force: true })
  for (const name of readdirSync(cache).filter((name) => name.endsWith(".git"))) {
    const config = join(cache, name, "config")
    if (existsSync(config) && readFileSync(config, "utf8").includes(pathToFileURL(place).href)) {
      rmSync(join(cache, name), { recursive: true, force: true })
    }
  }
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
  // Else git packs the repository after a commit while it goes on, and deletes objects under a clone.
  git(place, "config", "maintenance.auto", "false")
}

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

/** A clone on `main`. */
export function clone(): string {
  const place = join(temporary("release"), "pickman")
  git(ROOT, "clone", "--quiet", bare(), place)
  signed(place)
  // Without a slash behind it, because git takes the link below for a file.
  write(place, ".git/info/exclude", "node_modules\n")
  symlinkSync(join(ROOT, "node_modules"), join(place, "node_modules"), "junction")
  return place
}

/**
 * The clone that tests share, as its origin has it. One for each of them would take minutes. A test
 * leaves files that git does not know only below `web/` and `build/`.
 */
export function cleanClone(): string {
  shared ??= clone()
  git(shared, "switch", "--quiet", "--force", "main")
  git(shared, "reset", "--quiet", "--hard", "origin/main")
  git(shared, "clean", "--quiet", "--force", "-d", "--", "web")
  rmSync(join(shared, "build"), { recursive: true, force: true })
  const tags = git(shared, "tag").split("\n").filter(Boolean)
  if (tags.length > 0) git(shared, "tag", "--delete", ...tags)
  return shared
}

/** Changes a file of a clone and commits it. */
export function change(place: string, path: string, by: (text: string) => string): void {
  write(place, path, by(readFileSync(join(place, path), "utf8")))
  git(place, "commit", "--quiet", "--all", "--allow-empty", "--message=a change")
}

const refsOf = (place: string) => git(place, "for-each-ref", "--format=%(refname) %(objectname)").split("\n")

/** What the origin of a clone holds. */
export const pushed = (place: string) => refsOf(git(place, "remote", "get-url", "origin"))

/** What `build/` holds. */
export const builtIn = (place: string): string[] =>
  existsSync(join(place, "build")) ? readdirSync(join(place, "build")) : []

/** Everything that a release may change: the branch, the refs, the index, every file and `build/`. */
export const stateOf = (place: string) => ({
  head: readFileSync(join(place, ".git", "HEAD"), "utf8"),
  refs: refsOf(place),
  status: git(place, "status", "--porcelain"),
  build: builtIn(place),
  files: filesOf(place).map((path) => `${path} ${Bun.hash(readFileSync(join(place, path)))}`),
})

export const release = (place: string, args: string[], env: Record<string, string> = {}): Ran =>
  runIn(place, ["bun", "run", "release", ...args], { ...(process.env as Record<string, string>), ...env })

type Refusal = [word: string, time?: number]

/**
 * An environment with a git of its own in front. It writes down what it is asked for, and refuses each
 * of these words, every time or only the time with that number, counted from 1.
 */
export const gitThatRefuses = (...refusals: Refusal[]) => gitInFront("", refusals)

/**
 * The same, and when it is asked to set the refs, another program goes into the folder of the clone in
 * which the package was built, as a scanner or a terminal may. Windows removes no folder that a program
 * is in. It stays for that many milliseconds, or until `leave` is called, which removes the folder.
 */
export function gitBesideAProgram(place: string, stays: number, ...refusals: Refusal[]) {
  const asked = join(temporary("release-program"), "leave.txt")
  const program = `const { existsSync } = require("node:fs")
console.log("here")
const until = Date.now() + ${stays}
while (Date.now() < until && !existsSync(${JSON.stringify(asked)})) Bun.sleepSync(20)`
  const git = gitInFront(
    `if (args.includes("update-ref")) {
  const { readdirSync } = await import("node:fs")
  const release = readdirSync("build").find((name) => name.startsWith("release-"))
  const program = Bun.spawn([process.execPath, "-e", ${JSON.stringify(program)}], {
    cwd: "build/" + release + "/svelte",
    stdio: ["ignore", "pipe", "ignore"],
    detached: true,
  })
  await program.stdout.getReader().read()
  program.unref()
}
`,
    refusals,
  )
  const leave = () => {
    writeFileSync(asked, "")
    for (let tries = 1; ; tries += 1) {
      try {
        return rmSync(join(place, "build"), { recursive: true, force: true })
      } catch (error) {
        if (tries === 500) throw error
        Bun.sleepSync(20)
      }
    }
  }
  return { ...git, leave }
}

function gitInFront(first: string, refusals: Refusal[]) {
  const folder = temporary("release-git")
  const log = join(folder, "log.json")
  const real = Bun.which("git")
  if (real === null) throw new Error("git is not on the PATH")
  writeFileSync(log, "[]")
  const script = join(folder, "git.ts")
  writeFileSync(
    script,
    `const args = process.argv.slice(2)
const log = Bun.file(${JSON.stringify(log)})
const asked = [...(await log.json()), args]
await Bun.write(log, JSON.stringify(asked))
${first}for (const [word, time] of ${JSON.stringify(refusals)}) {
  const times = asked.filter((call) => call.includes(word)).length
  if (args.includes(word) && times === (time ?? times)) {
    console.error("this git refuses " + word)
    process.exit(1)
  }
}
const ran = Bun.spawnSync([${JSON.stringify(real)}, ...args], { stdio: ["inherit", "inherit", "inherit"] })
process.exit(ran.exitCode)
`,
  )
  writeFileSync(join(folder, "git.cmd"), `@"${process.execPath}" "${script}" %*\r\n`)
  writeFileSync(join(folder, "git"), `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`)
  chmodSync(join(folder, "git"), 0o755)
  // Windows writes the name of the variable as Path.
  const path = Object.keys(process.env).find((name) => /^path$/i.test(name)) ?? "PATH"
  return {
    env: { [path]: `${folder}${delimiter}${process.env[path]}` },
    /** The arguments of each call. */
    asked: () => JSON.parse(readFileSync(log, "utf8")) as string[][],
  }
}
