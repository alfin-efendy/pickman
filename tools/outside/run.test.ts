// What `bun tools/outside/run.ts` refuses, before it builds anything. That it builds and tests the three
// applications is shown by running it, which takes minutes and stands in AGENTS.md.

import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

import { SLOW } from "../check/slow"

const ROOT = join(import.meta.dir, "..", "..")
const GITHUB = "https://github.com/alfin-efendy/pickman.git"

const place = mkdtempSync(join(tmpdir(), "pickman-outside-test-"))
/** Where the command would put its folder. */
const outside = mkdtempSync(join(place, "temporary-"))
afterAll(() => {
  const left = readdirSync(outside)
  rmSync(place, { recursive: true, force: true })
  // A refusal comes before anything is copied.
  expect(left).toEqual([])
}, SLOW)

type Settings = Record<string, string>

/** An environment in which git also has these settings, beside those of the user. */
const withGit = (settings: Settings): Settings => ({
  ...(process.env as Settings),
  ...{ TEMP: outside, TMP: outside, TMPDIR: outside },
  GIT_CONFIG_COUNT: String(Object.keys(settings).length),
  ...Object.fromEntries(
    Object.entries(settings).flatMap(([key, value], at) => [
      [`GIT_CONFIG_KEY_${at}`, key],
      [`GIT_CONFIG_VALUE_${at}`, value],
    ]),
  ),
})

/** Not spawnSync, because a server of this process has to answer. */
async function run(args: string[], settings: Settings = {}, cwd = ROOT, more: Settings = {}) {
  const env = { ...withGit(settings), ...more }
  const ran = Bun.spawn(args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] })
  const [out, err, code] = await Promise.all([
    new Response(ran.stdout).text(),
    new Response(ran.stderr).text(),
    ran.exited,
  ])
  return { code, out, err }
}

const command = (args: string[], settings?: Settings, more?: Settings) =>
  run([process.execPath, "tools/outside/run.ts", ...args], settings, ROOT, more)

/** A program that writes down what it was given, and then gives up. `heard` empties what it wrote. */
function program(name: string): { path: string; heard: () => string[] } {
  const file = join(place, name)
  writeFileSync(file, `#!/bin/sh\nprintf '%s\\n' "$*" >> "$0.heard"\nexit 255\n`, { mode: 0o755 })
  const heard = () => {
    if (!existsSync(`${file}.heard`)) return []
    const lines = readFileSync(`${file}.heard`, "utf8").trim().split("\n")
    rmSync(`${file}.heard`)
    return lines
  }
  return { path: file.replaceAll("\\", "/"), heard }
}

describe("bun tools/outside/run.ts ends with 2 and says how it is called", () => {
  test.each([
    [[]],
    [["0.1.0"]],
    [["v0.1"]],
    [["path", "v0.1.0"]],
    [["v0.1.0", "--from"]],
    [["v0.1.0", "--from", "gitlab"]],
    [["path", "--from", "github"]],
  ])(
    "for %j",
    async (args) => {
      const ran = await command(args)
      expect(ran).toMatchObject({ code: 2, out: "" })
      expect(ran.err).toContain("bun tools/outside/run.ts <path|tag> [--from github]")
    },
    SLOW,
  )
})

test(
  "a tag that this repository does not have is named, with the way to make it",
  async () => {
    const ran = await command(["v99.0.0"])
    expect(ran.code).toBe(1)
    expect(ran.err).toContain("the tags v99.0.0 and svelte-v99.0.0 are not in this repository")
    expect(ran.err).toContain("bun run release 99.0.0")
  },
  SLOW,
)

describe("with --from github", () => {
  const source = join(place, "with tags")
  const standIn = join(place, "git hub.git")
  const forSvelte = ["svelte-v0.0.1-try", "--from", "github"]
  const redirected = { [`url.${pathToFileURL(standIn).href}.insteadOf`]: GITHUB }

  beforeAll(async () => {
    const git = async (...args: string[]) => {
      const ran = await run(["git", "-c", "user.name=T", "-c", "user.email=t@example.invalid", ...args])
      if (ran.code !== 0) throw new Error(ran.err)
    }
    await git("init", "--quiet", source)
    await git("-C", source, "commit", "--quiet", "--allow-empty", "--message=a version")
    await git("clone", "--quiet", "--bare", source, standIn)
    await git("-C", source, "tag", "svelte-v0.0.1-try")
    await git("-C", source, "tag", "v0.0.1-try")
  }, SLOW)

  const lines = (text: string) => text.split(/\r?\n/).filter((line) => line.startsWith("git push "))

  test(
    "a tag that is not there comes with a line that pushes it alone, and one that deletes it",
    async () => {
      const ran = await command(["svelte-v0.0.1-try", "--from", "github"], redirected)
      expect(ran.code).toBe(1)
      expect(ran.err).toContain("the tag svelte-v0.0.1-try is not on GitHub")
      const [push, remove, ...more] = lines(ran.err) as [string, string]
      expect(more).toEqual([])

      const asked = async (line: string, ...options: string[]) => {
        // Whatever the line says, git reaches nothing but folders of this machine.
        const onlyHere = { GIT_ALLOW_PROTOCOL: "file" }
        const said = await run([...line.split(" "), ...options], redirected, source, onlyHere)
        return { code: said.code, refs: said.out.match(/\S*:refs\/\S+/g) }
      }
      const tag = "refs/tags/svelte-v0.0.1-try"
      expect(await asked(push, "--dry-run", "--porcelain")).toEqual({ code: 0, refs: [`${tag}:${tag}`] })
      // Now for real, to the folder that stands in for GitHub, so that there is something to delete.
      expect(await asked(push, "--porcelain")).toMatchObject({ code: 0 })
      expect(await asked(remove, "--porcelain")).toEqual({ code: 0, refs: [`:${tag}`] })
      expect((await run(["git", "-C", standIn, "tag"])).out).toBe("")
    },
    SLOW,
  )

  test(
    "a version needs both of its tags there",
    async () => {
      const ran = await command(["v0.0.1-try", "--from", "github"], redirected)
      expect(ran.code).toBe(1)
      expect(ran.err).toContain("the tags v0.0.1-try and svelte-v0.0.1-try are not on GitHub")
    },
    SLOW,
  )

  test(
    "a repository that wants a sign-in ends with a reason, and does not wait for one",
    async () => {
      const window = program("window that asks")
      const server = Bun.serve({
        port: 0,
        fetch: () => new Response("", { status: 401, headers: { "www-authenticate": 'Basic realm="x"' } }),
      })
      try {
        const wantsSignIn = {
          [`url.${server.url.href}.insteadOf`]: "https://github.com/",
          "credential.helper": "",
        }
        // Git Bash names a program here that asks in a window.
        const ran = await command(forSvelte, wantsSignIn, { SSH_ASKPASS: window.path })
        expect(window.heard()).toEqual([])
        expect(ran.code).toBe(1)
        expect(ran.err).toContain("git cannot read https://github.com/alfin-efendy/pickman.git")
        expect(ran.err).toContain("gh auth setup-git")
        expect(lines(ran.err)).toEqual([])
      } finally {
        await server.stop(true)
      }
    },
    SLOW,
  )

  describe("over ssh, git uses the program that the user chose for it, and that one asks nothing", () => {
    const ssh = program("ssh of the user")
    const plink = program("plink of the user")
    test.each([
      ["core.sshCommand", { "core.sshCommand": `"${ssh.path}" -v` }, {}, ssh, "-v -oBatchMode=yes "],
      ["GIT_SSH_COMMAND", {}, { GIT_SSH_COMMAND: `"${ssh.path}" -4` }, ssh, "-4 -oBatchMode=yes "],
      ["GIT_SSH", {}, { GIT_SSH: ssh.path }, ssh, "-oBatchMode=yes "],
      ["core.sshCommand of PuTTY", { "core.sshCommand": `"${plink.path}"` }, {}, plink, "-batch "],
    ] as [string, Settings, Settings, ReturnType<typeof program>, string][])(
      "%s",
      async (_name, settings, variables, { heard }, begins) => {
        const overSsh = { "url.ssh://git@github.invalid/.insteadOf": "https://github.com/" }
        // Without what the user of this machine chose.
        const nobody = { GIT_CONFIG_GLOBAL: join(place, "none"), GIT_CONFIG_NOSYSTEM: "1" }
        const ran = await command(forSvelte, { ...overSsh, ...settings }, { ...nobody, ...variables })
        expect(ran.code).toBe(1)
        expect(ran.err).toContain("git cannot read https://github.com/alfin-efendy/pickman.git")
        const lines = heard()
        expect(lines).not.toEqual([])
        for (const line of lines) expect(line).toStartWith(begins)
      },
      SLOW,
    )
  })
})
