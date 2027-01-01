// The download of the scanners, with a stub for curl that gives what stands in the folder of the trial. What
// scanner.sh does while a scanner runs is tried with the steps of security.yml, in workflows.test.ts.

import { afterEach, describe, expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { testNeeding } from "../check/needs"
import { ROOT } from "../check/sandbox"

// The scanners run on Linux runners, and the `bash` of Windows may be the one of WSL.
const withJq = process.platform === "win32" ? test.skip : testNeeding("jq")

const places: string[] = []
afterEach(() => {
  for (const place of places.splice(0)) rmSync(place, { recursive: true, force: true })
})

const sha256 = (bytes: Uint8Array) => new Bun.CryptoHasher("sha256").update(bytes).digest("hex")

/** Installs a tool whose release is `file`, where versions.json asks for `sum`, and starts it. */
function install(tool: string, file: string, sum?: string) {
  const place = mkdtempSync(join(tmpdir(), "pickman-scanner-"))
  places.push(place)
  mkdirSync(join(place, "bin"))
  // The script of the tool, bare or in the folder that an archive of cargo-deny has.
  mkdirSync(join(place, "release", "folder"), { recursive: true })
  const archived = file.endsWith(".tar.gz")
  const script = join(place, "release", archived ? join("folder", tool) : file)
  writeFileSync(script, `#!/bin/sh\necho "${tool} starts"\n`, { mode: 0o644 })
  if (archived)
    expect(Bun.spawnSync(["tar", "-czf", file, "folder"], { cwd: join(place, "release") }).exitCode).toBe(0)
  const curl = `#!/bin/sh
while [ $# -gt 0 ]; do
  case "$1" in
  --output) shift; out="$1" ;;
  https:*) url="$1" ;;
  esac
  shift
done
echo "$url" > "$RUNNER_TEMP/asked"
cp "$RUNNER_TEMP/release/\${url##*/}" "$out"
`
  writeFileSync(join(place, "bin", "curl"), curl, { mode: 0o755 })
  const bytes = readFileSync(join(place, "release", file))
  const files = { "linux-x64": { name: file, sha256: sum ?? sha256(bytes) } }
  writeFileSync(
    join(place, "versions.json"),
    JSON.stringify({ tools: { [tool]: { version: "1.2.3", files } } }),
  )
  const command = `. "${join(ROOT, "tools", "security", "scanner.sh")}"; install_scanner ${tool}`
  const ran = Bun.spawnSync(["bash", "--noprofile", "--norc", "-eo", "pipefail", "-c", command], {
    cwd: place,
    env: {
      ...(process.env as Record<string, string>),
      PATH: `${join(place, "bin")}:${process.env["PATH"]}`,
      RUNNER_TEMP: place,
      GITHUB_PATH: join(place, "path"),
    },
  })
  const read = (name: string) =>
    existsSync(join(place, name)) ? readFileSync(join(place, name), "utf8").trim() : ""
  const added = read("path")
  const started =
    added === ""
      ? undefined
      : Bun.spawnSync([join(added, tool)])
          .stdout.toString()
          .trim()
  return { code: ran.exitCode, text: `${ran.stdout}${ran.stderr}`, asked: read("asked"), started }
}

describe("a scanner that a job installs", () => {
  withJq("is the file of versions.json, from the release of its version, and stands on the PATH", () => {
    expect(install("osv-scanner", "osv-scanner_linux_amd64")).toMatchObject({
      code: 0,
      asked: "https://github.com/google/osv-scanner/releases/download/v1.2.3/osv-scanner_linux_amd64",
      started: "osv-scanner starts",
    })
  })

  withJq("is found in the folder of its archive", () => {
    expect(install("cargo-deny", "cargo-deny-linux.tar.gz")).toMatchObject({
      code: 0,
      asked: "https://github.com/EmbarkStudios/cargo-deny/releases/download/1.2.3/cargo-deny-linux.tar.gz",
      started: "cargo-deny starts",
    })
  })

  for (const [tool, file, repository] of [
    ["gitleaks", "gitleaks_linux_x64.tar.gz", "gitleaks/gitleaks"],
    ["zizmor", "zizmor-linux.tar.gz", "zizmorcore/zizmor"],
    ["actionlint", "actionlint_linux_amd64.tar.gz", "rhysd/actionlint"],
  ] as const)
    withJq(`that is called ${tool} comes from the release of its makers`, () => {
      expect(install(tool, file)).toMatchObject({
        code: 0,
        asked: `https://github.com/${repository}/releases/download/v1.2.3/${file}`,
        started: `${tool} starts`,
      })
    })

  withJq("is not installed when it has another SHA-256 than versions.json", () => {
    const { code, text, started } = install("osv-scanner", "osv-scanner_linux_amd64", "0".repeat(64))
    expect({ code: code === 0, started }).toEqual({ code: false, started: undefined })
    expect(text).toContain("osv-scanner_linux_amd64 is not the file that versions.json names")
  })

  withJq("is refused when nobody wrote down where its release stands", () => {
    const { code, text, asked } = install("other", "other")
    expect({ code: code === 0, asked }).toEqual({ code: false, asked: "" })
    expect(text).toContain("scanner.sh does not know where the release of other stands")
  })
})
