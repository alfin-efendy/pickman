// Where the three applications take the packages from: this checkout by its path, or a tag of a release,
// in this repository or on GitHub.

import { join } from "node:path"
import { pathToFileURL } from "node:url"

import { brokeDownReason, start } from "../check/tool"
import { isVersion, presentVersion } from "../release/version"

const GITHUB = "https://github.com/alfin-efendy/pickman.git"

export type Asked = {
  /** `path`, or the tag. */
  word: string
  /** Without one, the packages come by path. */
  version?: string
  /** The tag of the built Svelte package was asked for, and the others may not be there. */
  onlySvelte: boolean
  github: boolean
}

/** What the command line asks for, or nothing when it cannot be read. */
export function read(args: string[]): Asked | undefined {
  const [word = "", ...rest] = args
  const github = rest.join(" ") === "--from github"
  if (rest.length > 0 && !github) return undefined
  if (word === "path") return github ? undefined : { word, onlySvelte: false, github }
  const [, svelte, version = ""] = /^(svelte-)?v(.+)$/.exec(word) ?? []
  return isVersion(version) ? { word, version, onlySvelte: svelte !== undefined, github } : undefined
}

export type Source = {
  /** The version that the packages have to carry. */
  version: string
  /** What the Svelte application writes behind `@pickman/svelte`. */
  svelte: string
  /** The repository and the tag that hold the other packages, which else stand below `root`. */
  git?: { url: string; tag: string }
  root: string
}

/** The ssh that the user chose for git, by the ways git has for that, in its order, and told to ask nothing. */
function quietSsh(): string {
  const { GIT_SSH_COMMAND, GIT_SSH } = process.env
  const set = start(["git", "config", "--get", "core.sshCommand"], { cwd: import.meta.dir }).out.trim()
  const chosen = GIT_SSH_COMMAND || set || (GIT_SSH ? `'${GIT_SSH}'` : "ssh")
  // PuTTY has another word for it.
  return `${chosen} ${/plink/i.test(chosen) ? "-batch" : "-oBatchMode=yes"}`
}

let ssh: string | undefined

/**
 * For every tool that takes something from git. None of them may wait for a sign-in that nobody sees:
 * git gives up instead, and says why.
 */
export const environment = (): Record<string, string> => ({
  ...(process.env as Record<string, string>),
  GIT_SSH_COMMAND: (ssh ??= quietSsh()),
  GIT_TERMINAL_PROMPT: "0",
  // Empty and not left out, or git asks in the window that Git Bash names in SSH_ASKPASS.
  GIT_ASKPASS: "",
  GCM_INTERACTIVE: "never",
  // Else Cargo signs in by itself, which knows less than git does.
  CARGO_NET_GIT_FETCH_WITH_CLI: "true",
})

const git = (root: string, ...args: string[]) => start(["git", ...args], { cwd: root, env: environment() })

function tagsOnGitHub(root: string): string[] {
  const ran = git(root, "ls-remote", "--tags", "--refs", GITHUB)
  if (ran.code === 0) return [...ran.out.matchAll(/\trefs\/tags\/(\S+)/g)].map(([, tag]) => tag as string)
  throw new Error(`${brokeDownReason(`git cannot read ${GITHUB}. git ls-remote`, ran)}
The repository is open to everybody. Where git asks for a sign-in all the same, it has to have one already:
\`gh auth setup-git\` lets it use that of the GitHub command line, and any other that git keeps works too.`)
}

const named = (tags: string[]) =>
  tags.length === 1 ? `the tag ${tags[0]} is` : `the tags ${tags.join(" and ")} are`

/** The packages that were asked for. It throws when a tag is not there. */
export function find(root: string, { version, onlySvelte, github }: Asked): Source {
  if (version === undefined) {
    return { root, version: presentVersion(root), svelte: `file:${join(root, "web", "svelte")}` }
  }
  const ofSvelte = `svelte-v${version}`
  const tags = onlySvelte ? [ofSvelte] : [`v${version}`, ofSvelte]
  const there = github ? tagsOnGitHub(root) : git(root, "tag", "--list", ...tags).out.split(/\r?\n/)
  const missing = tags.filter((tag) => !there.includes(tag))
  if (missing.length > 0 && github) {
    const refs = missing.map((tag) => `refs/tags/${tag}`).join(" ")
    throw new Error(`${named(missing)} not on GitHub. In a checkout that has ${tags.length === 1 ? "it" : "them"}, this pushes nothing else:
git push ${GITHUB} ${refs}
Do not push a trial: a ruleset of GitHub keeps what is pushed there as the tag of a version, and nobody can delete it.`)
  }
  if (missing.length > 0) {
    throw new Error(`${named(missing)} not in this repository. \`bun run release ${version}\` makes the tags of a version, \
for a trial only in a clone of its own, as AGENTS.md says`)
  }
  const url = github ? GITHUB : pathToFileURL(root).href
  // Bun takes an address with https of GitHub for a public repository and asks its server for an archive,
  // without the sign-in of git. This one it gives to git, which tries https first and then ssh.
  const forBun = github ? GITHUB.replace("https://", "git+ssh://git@") : `git+${url}`
  return { root, version, svelte: `${forBun}#${ofSvelte}`, git: { url, tag: `v${version}` } }
}
