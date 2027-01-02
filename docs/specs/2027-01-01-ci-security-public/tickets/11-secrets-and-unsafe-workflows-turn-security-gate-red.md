---
id: ci-security-public/11
type: story
title: "Secrets and unsafe workflows turn Security Gate red"
status: done
blocked_by: [10]
covers: [R23, R24]
areas: [workflows/secrets]
size: S
risk: high
human_gate: review
runs: isolated
tracker_key: ""
tracker_url: ""
pr: "https://github.com/alfin-efendy/pickman/pull/6"
---

# 11: Secrets and unsafe workflows turn Security Gate red

## Outcome

A secret in a file or in a commit of a pull request fails, and so does an unsafe workflow. Demo path: commit a made-up key in a throwaway clone, run the command of the job, and see it fail without showing the key.

## Why

The repository becomes public later, and a secret that is in its history by then cannot be taken back. Spec: ci-security-public R23, R24.

## Interfaces

Consumes (exists at this ticket's base):
- The workflow `security` in `security.yml` (from 10)
- The rule for each scanner (from 10)
- The group `tools` in `versions.json` (from 06)

Produces (exact, because 12 and 20 build on it):
- The jobs Secrets and Workflows of `security.yml`, which run every time.

## Acceptance criteria

- [ ] AC1 Given a made-up key in a tracked file, then Gitleaks fails, and its output names the file and not the value. Verify: the command of the job in a throwaway clone.
- [ ] AC2 Given a pull request whose first commit adds a key and whose second takes it away, then Gitleaks fails and names the first commit. Verify: the same clone with two commits.
- [ ] AC3 Given the repository as it is, then Gitleaks passes. The name of a key in the trials of the Rust gallery is accepted in `.gitleaks.toml`, with its reason. Verify: the command of the job over the whole history.
- [ ] AC4 Given an action that is pinned to a tag, then zizmor fails. Given an unknown key in a workflow, then actionlint fails. Verify: two trial workflows, their output in the pull request.
- [ ] AC5 Given no commits or no workflow file, then the job fails. Verify: a test of the step that reads the output.

## Test seam

The command lines of the three tools in a throwaway clone, and `workflows.test.ts` for the two jobs.

## Edge cases to pin

- The checkout of the job holds every commit of the pull request, and not only the last one.
- The made-up key never reaches this repository: it stands in the throwaway clone only.
- An accepted finding names one place, and not a whole folder.

## Scope

Owns: the jobs Secrets and Workflows, and `.gitleaks.toml`.
Touches shared: `security.yml` and `workflows.test.ts`, after 10.
Out of scope: a search for the private e-mail address, which belongs to the spec `public-repository`.

## Open questions

None.
