// The group `tools` of versions.json: the tools of the gates, each with its version and the SHA-256 of
// every file that somebody downloads.

import { afterEach, describe, expect, test } from "bun:test"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { removeSandboxes, ROOT, sandbox } from "./sandbox"
import { readVersions } from "./versions"

afterEach(removeSandboxes)

/** One tool as the spec's tables list it: its version, and for each system the file and its SHA-256. */
const tool = (version: string, files: Record<string, [string, string]>) => ({
  version,
  files: Object.fromEntries(
    Object.entries(files).map(([system, [name, sha256]]) => [system, { name, sha256 }]),
  ),
})

describe("versions.json", () => {
  test("holds every version, file and SHA-256 of the two tables of the spec", () => {
    expect(readVersions(ROOT).tools).toEqual({
      "osv-scanner": tool("2.8.1", {
        "linux-x64": [
          "osv-scanner_linux_amd64",
          "57f5f728d1d2e5fe74c38e9e900d3ce707316b206360cfc3a798eb997d183b1f",
        ],
      }),
      "cargo-deny": tool("0.22.3", {
        "linux-x64": [
          "cargo-deny-0.22.3-x86_64-unknown-linux-musl.tar.gz",
          "f035cdae94653ba549241b4ef9e442b35649e9f7f5c1ee462381571763a9ff8c",
        ],
      }),
      gitleaks: tool("8.30.1", {
        "linux-x64": [
          "gitleaks_8.30.1_linux_x64.tar.gz",
          "551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb",
        ],
      }),
      zizmor: tool("1.34.0", {
        "linux-x64": [
          "zizmor-x86_64-unknown-linux-gnu.tar.gz",
          "00033f081cb32597a3b65c1eb127d463fa2ea3a568ff3f0c0a0b7eeb4c0fed50",
        ],
      }),
      actionlint: tool("1.7.12", {
        "linux-x64": [
          "actionlint_1.7.12_linux_amd64.tar.gz",
          "8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8",
        ],
      }),
      // For Semgrep the file is an image, and the SHA-256 is its digest.
      semgrep: tool("1.190.0", {
        "linux-x64": [
          "semgrep/semgrep:1.190.0",
          "7addb2e70ff1a67e571b3b5ace219c6148b3cb0ba533008a6e1cf5d6ef164402",
        ],
      }),
      jscpd: tool("5.5.0", {
        "linux-x64": [
          "jscpd-linux-x64-gnu.tar.gz",
          "3ba60fd25d4aef361fbce189d57f1f08cf072ea99e4643fb4e53f06c3f01e28a",
        ],
        "windows-x64": [
          "jscpd-windows-x64-msvc.tar.gz",
          "87e8a33b4a85d15e72996e7ed45c7828d48242579dd9168042d02ce814790dbb",
        ],
        "darwin-arm64": [
          "jscpd-darwin-arm64.tar.gz",
          "73cebcc317fcfad3735dd669f032da35b93a2b965bf6d6775592a39fde0d8753",
        ],
      }),
      "cargo-shear": tool("1.14.1", {
        "linux-x64": [
          "cargo-shear-x86_64-unknown-linux-gnu.tar.gz",
          "282df08ba38e7fb2156d4e40bfd70bb9269c9c0563431d7865594ffcd422bb91",
        ],
        "windows-x64": [
          "cargo-shear-x86_64-pc-windows-msvc.zip",
          "439a3c203c177b06c538e13cfb7260972738b9e9e8dc6433d4ace416cf40eb36",
        ],
        "darwin-arm64": [
          "cargo-shear-aarch64-apple-darwin.tar.gz",
          "925a8e005a4966ce1e3f63d70743dbc68dd16e3369eea9aa91cfcb3ba61727cf",
        ],
      }),
    })
  })
})

type Entry = { version?: unknown; files?: Record<string, { name?: unknown; sha256?: unknown }> }

describe("readVersions", () => {
  /** The root of a copy whose versions.json has one fault in its group `tools`. */
  const broken = (fault: (tools: Record<string, Entry>) => void) => {
    const place = sandbox({ modules: false })
    const file = join(place, "versions.json")
    const versions = JSON.parse(readFileSync(file, "utf8")) as { tools: Record<string, Entry> }
    fault(versions.tools)
    writeFileSync(file, JSON.stringify(versions))
    return place
  }

  const faults: [string, (jscpd: Entry) => void][] = [
    ["without a version", (jscpd) => delete jscpd.version],
    ["with an empty version", (jscpd) => (jscpd.version = "")],
    ["without files", (jscpd) => delete jscpd.files],
    ["with no file at all", (jscpd) => (jscpd.files = {})],
    ["without the name of a file", (jscpd) => delete jscpd.files!["linux-x64"]!.name],
    ["without a SHA-256", (jscpd) => delete jscpd.files!["windows-x64"]!.sha256],
    ["with a SHA-256 that is too short", (jscpd) => (jscpd.files!["darwin-arm64"]!.sha256 = "73cebcc3")],
  ]
  for (const [what, fault] of faults) {
    test(`throws for a tool ${what}, and names it`, () => {
      const place = broken((tools) => fault(tools["jscpd"]!))
      expect(() => readVersions(place)).toThrow("jscpd")
    })
  }

  test("throws without the group of the tools", () => {
    const place = sandbox({ modules: false })
    const file = join(place, "versions.json")
    const versions = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>
    delete versions["tools"]
    writeFileSync(file, JSON.stringify(versions))
    expect(() => readVersions(place)).toThrow("names no tools")
  })
})
