# rust-layout: how do production Rust projects lay out a repository, and what should pickman take?

Read on 2026-12-26 in the local clones the user named, plus the UI framework one of them is built on. The user considers Ryuzi's own layout messy, so it is not an example.

| Repository | Commit | What it is |
|---|---|---|
| codex | 3cf6869a24, 2026-12-16 | a repository with several languages; Rust in `codex-rs/`, 177 members |
| grok-build | 2bdd1d6a, 2026-09-29 | a terminal agent, about 110 members, synced from a monorepo |
| photocraft | 76fc61a093, 2026-12-18 | a desktop application on egui |
| craft-libs | 78a6d78 (`research/src/craft-libs`) | the public UI framework under photocraft, MIT or Apache |

## What all of them do

- One Cargo workspace. Version, edition, licence, shared dependencies and lints are written once in the root (`[workspace.package]`, `[workspace.dependencies]`, `[workspace.lints]`) and inherited.
- Edition 2024, a pinned `rust-toolchain.toml`, `rustfmt.toml`, `clippy.toml`.
- Many small crates with one job, product prefix in the crate name.
- **Logic apart from drawing.** `xai-grok-markdown-core` beside `xai-grok-markdown`; `craft-behavior` ("depends on no egui crate") and `craft-theme` ("no egui, no I/O, no threads") beside the egui crates.

## What is worth taking, with its source

| Practice | Source |
|---|---|
| Rust in a folder of its own, with its own toolchain and lint files, inside a repository of several languages | codex, `codex-rs/` |
| Folder without the prefix, crate with it (`codex-rs/core` is `codex-core`) | codex |
| Dependencies point to lower layers only, checked by a command and not by review | photocraft, `xtask/src/layers.rs`, `cargo xtask layers` |
| `unsafe_code = "forbid"`; `unwrap_used` and `expect_used` denied | photocraft; codex and `craft-theme` |
| One integration binary per crate (`tests/it/main.rs` in 13 photocraft crates, `tests/all.rs` in 7 codex crates), unit tests beside the code | photocraft, codex |
| Tests check relations ("inside", "wider than"), not values somebody chose; a shared mechanism is tested once, at the mechanism | craft-libs, `docs/craft-framework.md` 8.1 |
| One version for all crates, tags never moved, an egui upgrade is a minor release | craft-libs, `docs/versioning.md` |

## What to leave

- **An egui fork.** photocraft and craft-libs run on their own fork with 28 extra commits. "An app must also patch egui and winit to the same forks, because `[patch]` applies only at the workspace root" (`docs/craft-framework.md` 3.7). Every application that uses pickman would have to do the same.
- `xtask`, `cargo-nextest`, `cargo-deny`: made for dozens of crates. pickman has three; the checks that all platforms share are written once in `tools/`.
- One very large UI crate: photocraft's `ui-egui` has 2,537 Rust files, codex's `tui` 1,500. One module per component keeps ours searchable.
- Crate features: codex bans them in its workspace. We need none.

## Tried here

A throwaway workspace in `rust/` with inherited version, edition and lints, two crates, used by an application of edition 2021 (the new Ryuzi uses 2021): works by path and by git tag, with the second crate found through the first.

## For later parts

- Colours: craft-libs raises derived colours to 4.5:1 for text and 3:1 for non-text cues, and only reports colours set by hand (5.7.3). Token dumps in text are its regression gate for a theme.
- Sizes: a scale, then a role, then the component. "No theme or size-preset token exists for one component"; sizes of a component's own drawing are named constants beside it (5.4). For us they belong in the component's contract, because three platforms read them.
- The checklist every component must meet: keyboard, visible focus, roles and names, reduced motion, a story for every state (7.1).
- photocraft bans `egui::ComboBox` because of egui#5225: check before Select and Combobox are designed.
- **For the TUI refactor:** codex bans `Color::Rgb` in ratatui: "Use ANSI colors, which work better in various terminal themes". A terminal version of pickman's colours has to face that question.

## Not checked

- `docs/authoring.md` and Appendix A of craft-libs; how the three projects release; build times.
