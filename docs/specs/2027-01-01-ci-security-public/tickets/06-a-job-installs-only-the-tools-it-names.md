---
id: ci-security-public/06
type: task
title: "A job installs only the tools it names"
status: ready-for-agent
blocked_by: []
covers: [R28]
areas: [tools/install, versions/tools]
size: M
risk: medium
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: ""
---

# 06: A job installs only the tools it names

## Outcome

`versions.json` holds the version and the checksum of every gate tool. One command installs the two tools that a person's machine needs, and the set-up of Linux installs only what it is asked for.

## Why

Each job pays for what it installs, and a tool without a checksum could be another one than the one that was measured. Spec: ci-security-public R28, Constraints (the two tables of tools), Modules and interfaces.

## Interfaces

Consumes (exists at this ticket's base):
- `versions.json`, `readVersions` and `tools/pictures/setup-linux.sh` (existing).

Produces (exact, because 08, 10, 11, 12, 14 and 18 build on it):
- The group `tools` in `versions.json`: `"<tool>": { "version": "…", "files": { "<system>": { "name": "…", "sha256": "…" } } }`. The systems are `linux-x64`, `windows-x64` and `darwin-arm64`.
- The tools of that group: `osv-scanner`, `cargo-deny`, `gitleaks`, `zizmor`, `actionlint`, `semgrep`, `jscpd` and `cargo-shear`. For `semgrep`, `name` is the image and `sha256` its digest.
- `bun tools/quality/install.ts` installs `jscpd` and `cargo-shear`, each in a folder of its version.
- `toolPath(name, versions)` in `tools/quality/install.ts` gives the path of an installed tool, or nothing when it is missing.
- `bash tools/pictures/setup-linux.sh [--with-libraries] [bun] [flutter] [browsers]` installs what is named, and everything when nothing is named.

## Acceptance criteria

- [ ] AC1 `versions.json` holds every version, file and SHA-256 of the two tables of the spec. Verify: a test that reads the group, and review against the spec.
- [ ] AC2 Given a machine without the two tools, when `bun tools/quality/install.ts` runs, then both start and say their versions. A second run downloads nothing. Verify: both runs on this machine, and a test with a stub for the download.
- [ ] AC3 Given a download with another SHA-256, then the command ends with 1, names the file and leaves nothing installed. Verify: a test with a stub for the download.
- [ ] AC4 Given `setup-linux.sh bun flutter`, then no browser is installed. An unknown name ends with 2. Verify: the test of the set-up, on Linux.
- [ ] AC5 Given a tool in `versions.json` without a version or a SHA-256, then `readVersions` throws and names the tool. Verify: a test.
- [ ] AC6 `AGENTS.md` names the command and the folder. Verify: review of the text.

## Test seam

`tools/quality/install.ts` with a stub for the download, and the test of `setup-linux.sh`, which runs on Linux only.

## Edge cases to pin

- `linux-env.sh` sets another `HOME`. The command and the checks find the same folder inside and outside of that shell, because both follow `PICKMAN` where it is set.
- A run that is broken off leaves no half tool behind.
- `cargo-shear` for Windows is a `.zip`, and the other files are `.tar.gz`.

## Scope

Owns: the group `tools`, the install command and the arguments of the set-up of Linux.
Touches shared: `versions.json`, with one new group, while 09 changes the line of the oldest Svelte. `AGENTS.md`.
Out of scope: starting a tool in a check (14, 18) or in a workflow (10, 11, 12).

## Hints (may be stale)

- `version()` in `linux-env.sh` reads `versions.json` line by line with `sed`, and takes the first line with that name.
- The set-up refuses a processor other than x86_64, so on this Mac its test needs a container for `linux/amd64` or a run on GitHub.

## Open questions

None.
