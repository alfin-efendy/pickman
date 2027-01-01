// What `bun run release` does. Everything is made beside the checkout first: the commit with the
// versions, the built Svelte package and its commit. Only the last step changes something that stands,
// and it takes back what it did when it fails. Nothing here pushes.

import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { basename, dirname, join } from "node:path"

import { BUN, brokeDownReason, start } from "../check/tool"
import type { StartOptions } from "../check/tool"
import { buildSvelte } from "./svelte"
import { carriesVersion, presentVersion, withVersion } from "./version"

/** git, which has to end with 0, so that no step goes on after one that failed. */
function git(args: string[], options: StartOptions): string {
  const ran = start(["git", ...args], options)
  if (ran.code !== 0) throw new Error(brokeDownReason(`git ${args[0]}`, ran))
  return ran.out.trim()
}

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

/** The files that are not as the last commit has them. */
const changes = (root: string): string[] =>
  git(["status", "--porcelain", "--untracked-files=all"], { cwd: root })
    .split("\n")
    .map((line) => line.trim().replace(/^\S+ +/, ""))
    .filter(Boolean)

/**
 * Throws when git was told to look for no change in a file, because `git status` says nothing of it
 * then. A release that went on would publish what nobody committed, or write over it.
 */
function refuseHidden(root: string): void {
  // One letter before each path: S or s for the one mark, any small letter for the other.
  const files = git(["ls-files", "-v"], { cwd: root }).split("\n")
  for (const [mark, letter] of [
    ["skip-worktree", /^S /i],
    ["assume-unchanged", /^[a-z] /],
  ] as const) {
    const hidden = files.filter((line) => letter.test(line)).map((line) => line.slice(2))
    if (hidden.length === 0) continue
    const see = `\`git update-index --no-${mark} ${hidden.join(" ")}\` lets it look again`
    throw new Error(`git looks for no change in ${hidden.join(", ")}, because of its mark ${mark}. ${see}`)
  }
}

/** The commit to start from. It throws when this checkout is not ready for these tags. */
function ready(root: string, tags: string[]): string {
  const branch = git(["branch", "--show-current"], { cwd: root })
  if (branch !== "main") {
    throw new Error(`a release starts on main, and this is ${branch === "" ? "no branch" : branch}`)
  }
  refuseHidden(root)
  const changed = changes(root)
  if (changed.length > 0) {
    const reason = `a release starts with everything committed, and this is not: ${changed.join(", ")}`
    if (!changed.every(carriesVersion)) throw new Error(reason)
    // One that is stopped between the files and main leaves these, already staged.
    const back = `\`git checkout HEAD -- ${changed.join(" ")}\` takes back all that is changed in them`
    throw new Error(`${reason}. If a release that was stopped left them, ${back}`)
  }
  const taken = git(["tag", "--list", ...tags], { cwd: root })
  if (taken !== "") throw new Error(`the tag ${taken.split("\n").join(" and the tag ")} exists already`)
  return git(["rev-parse", "HEAD"], { cwd: root })
}

/**
 * A commit of the files in `folder`, on top of the commit `onto` or, without one, of these files
 * alone. It has an index of its own, so nothing in the checkout notices.
 */
function commit(root: string, folder: string, message: string, onto?: string): string {
  const env = {
    ...(process.env as Record<string, string>),
    GIT_DIR: git(["rev-parse", "--absolute-git-dir"], { cwd: root }),
    GIT_WORK_TREE: folder,
    GIT_INDEX_FILE: `${folder}.index`,
  }
  const beside = { cwd: folder, env }
  if (onto !== undefined) git(["read-tree", onto], beside)
  // --force, because .gitignore and the settings of a user may leave out what is built.
  git(["add", "--force", "--ignore-removal", "."], beside)
  const tree = git(["write-tree"], beside)
  return git(["commit-tree", ...(onto === undefined ? [] : ["-p", onto]), "-m", message, tree], beside)
}

/**
 * Removes a folder in which a release was built. One that cannot be removed is named and stays, because
 * it says nothing about whether the release stands.
 */
function tidyUp(folder: string, say: (line: string) => void): void {
  for (let tries = 1; ; tries += 1) {
    try {
      return rmSync(folder, { recursive: true, force: true })
    } catch (error) {
      // Windows removes no folder that another program is in, and a scanner is gone in a moment. Bun
      // takes the option maxRetries and does nothing with it.
      if (tries < 20) {
        Bun.sleepSync(100)
        continue
      }
      // All that stood in it may be gone, and the next release has to know it again.
      try {
        mark(folder)
      } catch {
        // The line below names it all the same.
      }
      const stays = `build/${basename(folder)} stays, because it cannot be removed now`
      return say(`${stays}: ${reasonOf(error)}. The next release tries again.`)
    }
  }
}

/** Stands in each folder that a release makes, because a folder of the user may be called alike. */
export const MARK = "made-by-bun-run-release"

const mark = (folder: string) => writeFileSync(join(folder, MARK), "")

/** The folders that a release left in `build`, because it was stopped or could not remove its own. */
const leftIn = (build: string): string[] =>
  readdirSync(build, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(build, entry.name, MARK)))
    .map((entry) => join(build, entry.name))

/** Makes the release, or throws the reason and leaves everything as it was. */
export function release(root: string, version: string, say: (line: string) => void): void {
  const ofAll = `v${version}`
  const ofSvelte = `svelte-v${version}`
  // First, because the version in the files is that of the last commit only when nothing is changed.
  const before = ready(root, [ofAll, ofSvelte])
  const present = presentVersion(root)
  if (Bun.semver.order(version, present) <= 0) {
    throw new Error(`the packages carry ${present} already, and a release only goes up`)
  }
  const files = withVersion(root, version)

  say("The check has to be green first, which takes some minutes.")
  const check = Bun.spawnSync([BUN, "run", "check"], { cwd: root, stdio: ["ignore", "inherit", "inherit"] })
  if (check.exitCode !== 0) throw new Error("the check is red")

  // Below build/, which git leaves out, and inside the checkout, where the packager finds Svelte.
  const build = join(root, "build")
  mkdirSync(build, { recursive: true })
  for (const older of leftIn(build)) tidyUp(older, say)
  const beside = mkdtempSync(join(build, "release-"))
  mark(beside)
  try {
    const versions = join(beside, "versions")
    for (const [path, text] of files) {
      mkdirSync(dirname(join(versions, path)), { recursive: true })
      writeFileSync(join(versions, path), text)
    }
    const next = commit(root, versions, `chore(release): version ${version}`, before)

    const svelte = join(beside, "svelte")
    buildSvelte(root, svelte, version)
    const built = commit(root, svelte, `chore(release): @pickman/svelte ${version}, built from ${next}`)

    // The check takes its time, and somebody may have worked here meanwhile.
    if (ready(root, [ofAll, ofSvelte]) !== before) throw new Error("main has moved since the release began")

    const versionsOf = (from: string) => ["checkout", "--quiet", from, "--", ...files.keys()]
    try {
      git(versionsOf(next), { cwd: root })
      // All three or none of them.
      const refs = [
        `update refs/heads/main ${next} ${before}`,
        `create refs/tags/${ofAll} ${next}`,
        `create refs/tags/${ofSvelte} ${built}`,
      ]
      git(["update-ref", "-m", `release ${version}`, "--stdin"], { cwd: root, input: `${refs.join("\n")}\n` })
    } catch (error) {
      // Not its exit code: git also complains of a file that it could not write in the first place.
      start(["git", ...versionsOf(before)], { cwd: root })
      const left = changes(root)
      if (left.length === 0) throw error
      throw new Error(`${reasonOf(error)}, and these files are not as before: ${left.join(", ")}`, {
        cause: error,
      })
    }
  } finally {
    tidyUp(beside, say)
  }

  say("")
  say(`Version ${version} stands on main, with the tags ${ofAll} and ${ofSvelte}. This pushes them:`)
  say(`git push --atomic origin main ${ofAll} ${ofSvelte}`)
}
