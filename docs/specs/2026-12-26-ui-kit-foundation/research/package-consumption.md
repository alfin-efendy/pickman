# package-consumption: How can Ryuzi use pickman's packages while the repository is private and no registry is used?

Checked on 2026-12-26. "Tried" means run here on Bun 1.5.0 against a throwaway local repository.

## Answer

| Toolchain | A package in a subfolder of a git repository | A local folder | Evidence |
|---|---|---|---|
| Cargo | Yes. It "traverses the file tree to find `Cargo.toml` file for the requested crate anywhere inside the `git` repository"; `tag` picks the version | Yes, the path must be the crate's own folder | https://doc.rust-lang.org/cargo/reference/specifying-dependencies.html |
| Dart pub | Yes, with `path` relative to the repository root; `ref` or, from Dart 3.9, `tag_pattern` with a version range | Yes | https://dart.dev/tools/pub/dependencies |
| Bun | **No.** `#v0.1.0&path:/packages/svelte` fails with "no commit matching" | Yes (`file:`) | tried |
| Bun, tag whose root is the package | Yes: a tag made with `git subtree split --prefix=packages/svelte` installs and imports | | tried |
| Bun, tarball made by `bun pm pack` | Yes, from a local file | | tried |

- Private access: Dart and Cargo use the machine's own git access. For Bun the git form was tried on a local repository only, not against GitHub.
- pub.dev refuses packages with git or path dependencies, crates.io refuses crates that need code from outside crates.io (same pages). The kit's own packages have none, apart from `pickman-egui` on `pickman-tokens`, which carries a path and a version together.

## GitHub Actions on a private repository

https://docs.github.com/en/billing/concepts/product-billing/github-actions, read 2026-12-26. The allowance is money, not minutes: $12 a month on GitHub Free, $18 on Pro. Public repositories pay nothing for standard runners.

| Runner | Price per minute | Minutes in $12 (calculated) |
|---|---|---|
| Linux, 2 cores, x64 | $0.006 | 2,000 |
| Windows, 2 cores | $0.010 | 1,200 |
| macOS | $0.062 | 193 |

The plan of the account alfin-efendy is not visible to the token used here.

## Versions that bind the crates

egui 0.38.1 needs Rust 1.95 and is written in edition 2024 (`research/src/egui/Cargo.toml:26-29`). The new Ryuzi uses edition 2021 and names no minimum Rust version (`apps/cli/Cargo.toml:4`). Crates of different editions work together.
