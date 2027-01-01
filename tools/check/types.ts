// What a check of `bun run check` sees, and what it gives back.
// A check is one file in checks/ that exports `part` and `run()`. It is found by its folder, so
// no list names it, and a new check is found by itself.

/** The five parts of the check. Each runs on its own, and `bun run check <part>` runs one. */
export const PARTS = ["design", "web", "flutter", "rust", "quality"] as const

export type Part = (typeof PARTS)[number]

export const isPart = (name: string): name is Part => (PARTS as readonly string[]).includes(name)

/** The exact versions of every tool, from versions.json. Every check reads them from there. */
export type Versions = {
  bun: string
  flutter: string
  dart: string
  rust: string
  playwright: string
  /** The revision of each browser of Playwright, as Playwright itself numbers them. */
  browsers: Record<string, string>
  /** The oldest and the newest Svelte the package allows. Both are tested. */
  svelte: { oldest: string; newest: string }
  /** The tools of the gates, by their names. Each is downloaded and compared with its SHA-256. */
  tools: Record<string, Tool>
}

/** A tool of a gate: its version, and the file of each system that has one, such as `linux-x64`. */
export type Tool = {
  version: string
  files: Record<string, { name: string; sha256: string }>
}

/** Everything a check is given. A later ticket adds to it. */
export type CheckInput = {
  /** The root of the repository to check. Every place a check gives is relative to it. */
  root: string
  versions: Versions
}

/** Why a check failed: the file or the tool, and what is wrong with it. */
export type Failure = { place: string; reason: string }

/** What a check gives back. A note is printed under its part and changes no exit code. */
export type CheckResult = { failures: Failure[]; notes: string[] }

export type Check = {
  part: Part
  run: (input: CheckInput) => CheckResult | Promise<CheckResult>
}
