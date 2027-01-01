# exposure: what should not become public as it is, or would be wrong or unlawful to show?

## Answer
- **No secrets found** by pattern search over `git log --all -p` (998 commits). gitleaks and trufflehog are not installed, so this is no scanner-grade result.
- **A real e-mail address becomes public**: one distinct author address, not noreply, on all 998 commits; committers are that address (993) and GitHub's noreply (5) (`git log --all --format=%ae` / `%ce`). Author names: "Alfin Pratama Efendy", "alfin-efendy".
- **The text says "private"** and would be false or odd once public: `LICENSE:5` and its copies.
- **The private project Ryuzi is described**, including that the user considers its layout messy (`docs/specs/2026-12-26-ui-kit-foundation/research/rust-layout.md:3`). `gh repo view alfin-efendy/Ryuzi` says PRIVATE.
- **Third-party rights are mostly in order** (fonts, beUI, TypeScript patch). Two gaps: beui-native and the Flutter template files are not given their own notices.
- **Nothing found that is clearly unlawful to show**; this is not legal advice.

## Details for the spec
S = `docs/specs/2026-12-26-ui-kit-foundation`

| What | Where | Severity |
|---|---|---|
| Personal e-mail in commit metadata | all refs | user decides; only a history rewrite removes it |
| "This software is private" | `LICENSE:5`, `flutter/pickman/LICENSE`, `flutter/gallery/LICENSE`, `web/svelte/LICENSE`, `web/gallery/LICENSE`, `rust/LICENSE` | should change |
| "All rights reserved": visitors may view and fork under GitHub's terms but get no licence to use | `LICENSE:3` | user decides |
| "private repository", private access, `git+ssh`, 404 without sign-in | `AGENTS.md:356-366` | should change |
| "$12 a month" allowance (a private-repository figure) | `AGENTS.md:382`, `.github/workflows/ios.yml:2`, S`/spec.md:164`, S`/tickets/00-epic.md:59`, `tickets/28-*.md:59`, S`/research/package-consumption.md:18-22` | should change in AGENTS.md; dated records elsewhere |
| "The repository is private", decision "stays private" | S`/spec.md:125,162,709`, `tickets/00-epic.md:57` | should change or mark as historical |
| Ryuzi internals: layout opinion, edition, `apps/cli/Cargo.toml`, decision record, plans | `rust-layout.md:3,40`, `package-consumption.md` ("Versions that bind the crates"), S`/spec.md:138,799`; 10 tree files name Ryuzi | user decides |
| Local path `D:\Documents\repo\project\pickman` (no user name in it); `C:\nvm4w\nodejs`, "the user's machine" | 9 ticket files (`git grep -lE 'D:\\Documents\\repo'`), `tickets/02-*.md:73` | should change (low) |
| The user's own words, in Indonesian, quoted from chat | S`/spec.md:28-34,655` | user decides |
| WSL distribution name `my-ubuntu` | `AGENTS.md`, `tools/pictures/`, 11 tree files | harmless |
| PR #1 body: ticket files naming a machine folder stay "while the repository is private" | `gh pr view 1` | should change (follow up on it) |
| PR texts #4, #5: known faults, review process, which model reviewed | `gh pr view 4`, `5` | user decides |
| beui-native (MIT, "Copyright (c) 2026 beUI and Saurabh …"): sheet spring taken from it, but only beUI's notice is reproduced | `THIRD_PARTY_NOTICES.md:48`; `gh api repos/starc007/beui-native/contents/LICENSE` | should change (low) |
| Flutter-generated runner, Xcode project, default-named icons and launch images (Flutter is BSD-3): no notice | `flutter/gallery/windows/`, `flutter/gallery/ios/` | should change (low); image origin not compared with the template |

Checked and in order:
- Fonts: OFL files lie beside each packaged copy; neither reserves a font name (`design/fonts/README.md`, `tools/fonts/fonts.test.ts:127-130`); both are in the notices.
- TypeScript patch: named, Apache-2.0.
- `S/mockups/pickman.figcraft` is a zip (`document.json`, `thumbnail.png`); no user path, e-mail or Ryuzi string found by grep. It needs a proprietary-or-not check by the user (tool's terms unknown to me).
- `settings-desktop.png` viewed: sample data looks invented. Other PNGs not viewed; none of those checked has PNG text/EXIF chunks.
- `D:\work\harbour-api` in radio-group examples is sample text.
- `package.json` files have `private: true`, `SEE LICENSE IN LICENSE`; no `repository` field matched.
- No README.md at the root.
- Size: `size-pack: 18.30 MiB`. Largest blobs: `settings-phone.png` 549 kB, two `Inter.ttf` 425/422 kB, `pickman.figcraft` 374 kB, then mockup PNGs (196–361 kB). No concern.

Actions logs and the artifact (1, named `pictures`) would become visible with the repository. One successful `check` log was grepped for user name, gmail and Ryuzi: 0 hits. Other logs not read.

## Not found
- Tokens and keys (`ghp_`, `github_pat_`, `AKIA`, `sk-`, `xox`, `AIza`, `figd_`, `npm_`, JWT, `PRIVATE KEY`): none in history. Assigned password/secret/token literals: only test and CSS strings.
- `.env`, key, keystore or log files ever added: none; only the `.figcraft` matched.
- Paid kits or copied proprietary design (Untitled UI, Tailwind UI, shadcnblocks, Magic UI, Aceternity): none.
- Force pushes in GitHub's activity: 0 (4 branch deletions). Releases and issues: none listed. All five PR head commits exist locally.

## Questions for the user
1. May your e-mail address stay in the history, or should it be rewritten?
2. Keep "All rights reserved" (visible, not usable), or choose an open-source licence?
3. May Ryuzi's existence, plans and your remark on its layout be public?
4. Should specs, tickets, mockups and quoted chat stay in the public repository?
5. Did any part of the design or icons come from a source not named in the repository? The files cannot show that.
