# Working in this repository

pickman is one UI kit for Svelte (web), Flutter (phones) and egui (desktop). One set of values,
one set of names, one motion, on three platforms. The spec and the tickets stand in
`docs/specs/`. `DESIGN.md` is the readable half of the design.

The rules that belong to one platform stand in `web/AGENTS.md`, `flutter/AGENTS.md` and
`rust/AGENTS.md`.

## Commands

Bun is the only JavaScript runtime. Every command runs from the root of the repository.

| Command | What it does |
|---|---|
| `bun install` | installs what the checks need; nothing reaches a user of the kit |
| `bun run generate` | turns `design/` into the generated files of every platform, and prints the path of each file that changed |
| `bun run check [design\|web\|flutter\|rust\|quality]` | the one entrance for every check: formatting, types, layers, contracts, generated files, vectors, cases and pictures |
| `bun run check --only <check>` | runs one check, named as its file in `tools/check/checks/` without `.ts` |
| `bun run check --only <check> --shard <i>/<n>` | runs one of `n` shares of a check that can be split |
| `bun run check [part…] --join <folder>` | puts the records of the shares together and runs the checks that read them |
| `bun run gallery <web\|flutter\|egui> [page]` | opens a gallery at a page |
| `bun run pictures <web\|flutter\|egui> [page]` | makes the pictures of a platform and compares them with the accepted ones |
| `bun run compare` | one HTML page with all three platforms side by side |
| `bun run release <version>` | the version in every package and the tags, all on this machine |
| `bun tools/outside/run.ts <path\|tag> [--from github]` | builds and tests three applications outside the repository, which take the packages by path or at a tag |
| `bun test` | the tests of `tools/` and of the web, without the browser tests |

A writer in `tools/generate/writers/` and a rule in `tools/generate/rules/` are each one file,
found by its folder, and are called with one object, `GenerateInput` from
`tools/generate/types.ts`: `{ root, tokens }`.

An icon is one file in `design/icons/`, and its name is the name of the icon. It stands on a grid of
16 with lines of 1.5, and its paths use only `M`, `L`, `H`, `V` and `C` and are never closed: a
platform draws them as lines and fills nothing. The words of the kit stand in `design/words.json`.
Texts are compared with `fold`, which stands in the behaviour layer of each platform.

Per platform: `cargo build`, `cargo clippy --workspace --all-targets` and `cargo test` in
`rust/`, where a warning fails the check as an error does; `flutter analyze` and `flutter test` in
`flutter/pickman` and `flutter/gallery`. Flutter is not on the PATH of every shell; add it before a
`flutter` or `dart` command.

Two tools of the gates do not come with `bun install`: jscpd and cargo-shear. `bun tools/quality/install.ts`
installs them in the versions of the group `tools` of `versions.json`, compares each download with its
SHA-256 and says the version of each. They stand below `~/.local/share/pickman/`, on Windows below
`%LOCALAPPDATA%\pickman\`, and below `PICKMAN` where that is set, each in a folder of its version. A check
finds one with `toolPath(name, versions)` of that file, so the PATH need not change.

## The check

`bun run check` runs the parts `design`, `web`, `flutter`, `rust` and `quality`, and lists every
failure with its place and its reason. A missing tool is a failure too. Beside each check stand the
seconds from its start to its end. With a part behind it, it runs that part only, and with
`--only <check>` that one check, such as `--only 21-web-format`. A part without a check says so.
`--only` stands alone, without a part, because a check belongs to one already. The command ends with
0 when nothing failed, with 1 and the list when something did, and with 2 when it was asked for
something that is no part and no check, for `--only` beside a part or `--join`, for a share that is
none or a check that cannot be split, or for a folder that is not there.

`--only <check> --shard <i>/<n>` runs the share `i` of `n`, counted from 1. Each test belongs to exactly
one share, and a share without a test passes with a note. A check that can be split exports
`splits = true` and is given `share`. There are four: `23-web-tests`, `24-web-browser`, `33-flutter-tests` and
`43-rust-tests`. A share takes away what an earlier run wrote below `build/`, as the whole check does, so
whoever runs several shares in one checkout copies `build/cases/` and `build/sweeps/` away after each.

`--join <folder>` merges those copies and runs the checks that read them, which export
`records = "reads"`; a check that writes them exports `records = "writes"`. With parts named, it runs
the checks of those parts only. The folder holds one folder for each share, of any name, with `cases/`
and `sweeps/` in it as they stood below `build/`:

```text
<folder>/<share>/cases/<platform>/…
<folder>/<share>/sweeps/<platform>/…
```

The join takes away `build/cases/` and `build/sweeps/` and writes the merged records there. A case that
no share recorded fails, and of two results of one case the failed one counts. It needs Bun and the
repository, and no browser, Flutter or Rust.

- A check is one file in `tools/check/checks/` that exports `part` and `run()`, and is found by
  its folder. `run()` is given `{ root, versions }` (`CheckInput` in `tools/check/types.ts`), with
  `share` beside them for one share, and gives `{ failures: [{ place, reason }], notes: [text] }`. A note is printed under its part and
  changes no exit code. The checks of a part run in the order of their file names, so the numbers
  in front of their names are the order: versions first, then formatting, types and tests.
- `versions.json` holds the exact version of every tool: Bun, Flutter with its Dart, Rust,
  Playwright with the revision of each browser, and the oldest and the newest Svelte. Every check
  and every workflow reads them from there, and nothing writes a version anywhere else.
- The formatting checks look only at files that git tracks, and leave generated files and
  everything below `design/` and `docs/` as they are. Prettier reads `.ts`, `.svelte`, `.css`,
  `.json`, `.yaml` and `.html`; Markdown is left to the people who read it and to the lint of
  `DESIGN.md`. Dart is read by `dart format`, Rust by `rustfmt`.
- The type checks, which are `tsc`, `svelte-check`, `flutter analyze` and `cargo clippy`, fail only
  for files that git tracks. What they find in another file is a note that names it. An error of no
  file at all, such as a broken configuration, is always a failure.
- A test of TypeScript is called `*.test.ts`, stands beside what it tests and imports from
  `bun:test`. A browser test is called `*.spec.ts`, stands in `web/gallery/tests/` and imports from
  `@playwright/test`. The folder decides which runner starts a test: `bunfig.toml` keeps Bun out of
  `web/gallery/tests/`, and Playwright looks nowhere else. No list names a test.
- A test or a hook without a limit of its own may take 60 s, by `tools/check/limit.ts`, and a browser test
  120 s, by `playwright.config.ts`. A test that starts a slow tool passes `SLOW` from `tools/check/slow.ts`.
- A test that calls a tool which may be missing is written with `testNeeding("flutter")` from
  `tools/check/needs.ts`, and one that needs a package below `node_modules` with `testNeedingPackage`. Without
  it the test shows as skipped, under a name that says what is missing. With `PICKMAN_EVERY_TOOL=1` in the
  environment it fails instead, so a machine that has to have everything sets that; any other value changes
  nothing. A test for another system or another browser skips itself, also there.
- The tests of a check run against a copy of the repository with one fault in it, never against
  this checkout. `tools/check/sandbox.ts` makes such a copy; it leaves `*.test.ts` out, so that
  `bun test` inside a copy can never start `bun run check` again.
- The layers and the dependencies of the packages are checked by `25-web-layers.ts`,
  `34-flutter-layers.ts` and `44-rust-layers.ts`, in the files that git tracks. They refuse an
  import from an earlier layer to a later one, a circle of components, `material` and `cupertino`,
  and whatever the spec does not let a package pull in. In `shared` each file or folder is a
  component of its own, such as `shared/cut-text`. An import that takes only a type counts, and so
  does one through a list such as `pickman.dart`. A test file and a gallery are free of the layers.
- `bun run pictures`, `bun run compare` and `bun run release` each start one file in
  `tools/commands/`, named after the command, exporting `start(args)`, which gives the exit code.
  `bun run gallery <platform>` starts `open(page, choices)` in `tools/gallery/<platform>.ts`.

## The part quality

The part `quality` holds the gates on how the code is written. A gate is one check in `tools/check/checks/`, from
`50` to `59`, that exports `part = "quality"`. It reads the product code: every tracked source file except
generated files, which `.gitattributes` marks, tests, and what stands below `docs/` and `design/`. Galleries and
`tools/` are product code. A test is a file in a folder `test`, `tests` or `integration_test`, or one called
`*.test.ts`, `*.spec.ts`, `*_test.dart` or `*-of-a-test.ts`. `productCode(root, endings)` in
`tools/quality/product.ts` gives these files, and a gate asks it rather than choosing them by itself.

`51-quality-typescript.ts` reads the TypeScript with `bun lint`, which comes with Bun. It fails for an error or a
warning of its default rules in every tracked file of TypeScript or JavaScript that is not generated, tests
included, and for a function of the product code with a cyclomatic complexity above 20. No rule that needs types
runs, and no `.svelte` file is read. A finding is accepted by a comment above its line that switches off that one
rule, `// eslint-disable-next-line <rule>`, with the reason above it; a comment that switches off nothing fails
too.

`50-quality-duplicates.ts` fails for a copy of at least 5 lines and 70 tokens in the product code of TypeScript,
Svelte, Dart or Rust, and names its places. The two numbers stand in `.jscpd.json`. `.jscpd-baseline.json` names
the copies that were there before, by what they say and at how many places: every run of 30 tokens at those
places, without comments, as a hash. So lines added above one, a changed comment, or another name or folder of
its file change nothing, and a copy or one of its places that somebody takes away fails nothing. A third place of
a recorded copy is a new one, and so is a recorded copy that grows or changes. It also fails when jscpd read no
file of one of the four languages, because a wrong setting would then let every copy pass.

Two gates read Dart with dart_code_linter, a development dependency of both Flutter packages, over every folder of
Dart product code at once. `52-quality-dart-complexity.ts` fails for a function with a cyclomatic complexity above
20. It counts with the parts of that tool, by `tools/quality/dart-complexity.dart`, because the tool's own reports keep
one function to a name in a file. `53-quality-dart-unused.ts` fails for a file that no product code
imports and for a declaration at the top of a file that no product code uses; a test is no such use, and what
`pickman.dart` exports, by its `show` and `hide`, is. Such a finding is accepted by a comment with the reason:
`// ignore: cyclomatic-complexity` above a function, `// ignore: unused-code` above a declaration, and above its
`///` comment when it has one, and `// ignore_for_file: unused-files` in a file, whose imports then count as no
use either. The lints of Dart are flutter_lints, named by `analysis_options.yaml` in both packages, and
`32-flutter-analyze.ts` reads them.

A finding is mended: what stands twice is written once. When that would do harm, it is accepted with a reason,
in a comment beside the code, or in the configuration where the tool has no comment. Only the baselines of
jscpd, which the gate writes, and of knip hold entries without one, and **a new entry in a baseline is explained in the
pull request**. For a copy, `bun tools/check/checks/50-quality-duplicates.ts --update-baseline` writes the
baseline again; never change it by hand.

`54-quality-unused.ts` runs knip, and fails for a file, an export, a type or a dependency of TypeScript and Svelte
that nothing uses. knip reads the tests too, so what only a test uses is used, and also a test can hold what is
unused. `knip.ts` says what it reads: a folder whose files are found by their names is an entry, so a new check or
writer needs no line there, what `@pickman/svelte` exports is public, and the files that `.gitattributes` marks as
generated are not reported. A false alarm is settled in `knip.ts`, with its reason. The findings that were there
before stand in `.knip-suppressions.json`, which `bun x knip --suppress-all` writes; never change it by hand. It
records whatever stands unused at that moment, so read its diff. An entry whose finding is gone fails nothing.

jscpd has to be installed, by `bun tools/quality/install.ts` as under "Commands". Without it the gate fails and
names that command, and a test that needs it, written with `testNeeding("jscpd")`, is skipped.

For Rust, `55-quality-rust-unused.ts` runs cargo-shear over the workspace, tests included. It fails for a crate
that a manifest names and no code uses, and for a Rust file that no module names; an empty file that a module
names stays. It changes nothing, and it needs cargo-shear as the gate for copies needs jscpd. An accepted
finding stands in `[package.metadata.cargo-shear]` of its manifest, with the reason in a comment. Complexity is
Clippy's: `42-rust-clippy.ts` fails for a function with a cognitive complexity above 15, the number in
`rust/clippy.toml`. Clippy measures no function marked `#[test]`, so the check reads the workspace a second time,
from a copy below `rust/target/test-bodies/` in which each such mark is `#[cfg(test)]`. A test that stays above the
limit is marked with `#[allow(clippy::cognitive_complexity)]` and the reason in a comment; the first run refuses an
`#[expect]` there, which it never sees fulfilled.

## A component is complete

`29-web-coverage.ts`, `39-flutter-coverage.ts` and `49-rust-coverage.ts` fail when a platform that a contract
sets to `true` lacks one of these, and name the component, the platform and the file. `tools/check/coverage.ts`
says where each of them stands.

- its code, and the component in that file;
- a passing case. The cases that ran have to be those of the contract, so the three platforms list the same.
  A case may be left out only where its `only` does not name the platform;
- its page in the gallery: `example` with its ending, the file of each fixture that a case or an example of that
  platform stands in, and the examples in `design/gallery/`;
- its page in `docs/components/` and the copy in the package.

`README.md` lists the components that are "Not built yet." on a platform. Take one out of the list when the last
platform has built it: `tools/repository/documents.test.ts` compares the list with the contracts.

A platform with a reason has no code: git tracks no file in the folder of the component, nor in that of its
example and fixtures. As soon as one is there, the contract has to say `true`. When a platform goes back to a
reason, delete its generated look files by hand, because `bun run generate` leaves them there.

## The pictures

`bun run pictures <web|flutter|egui> [page]` makes the pictures of a gallery, compares them pixel by
pixel with the accepted ones, and names each that is new, differs or is left over. It then ends
with 1, and `build/pictures/<platform>/` holds the `new` ones, the `accepted` ones and the marked
`difference`. With `--accept` the new ones become the accepted ones; committing them accepts them
for everybody, so look at them first.

- The accepted pictures stand in `web/gallery/pictures/`, `flutter/gallery/pictures/` and
  `rust/gallery/pictures/`, in scale 1. Letters and edges differ between systems, so those of the
  web and of Flutter are made on Linux and those of egui on Windows. `bun run check` compares the
  pictures of the system it runs on and says which it left out.
- A platform takes part with one file, `tools/pictures/<platform>.ts`, that exports
  `make(pages, folder, scale)`. It writes `<page>/<example>.<mode>.png` below `folder`, in lower case
  with hyphens, and `mode` is `light` or `dark`. With no pages it makes every page. It runs in the
  root of the checkout, as a process of its own.
- From Windows, the command draws in the WSL distribution `my-ubuntu`. It copies the files that git
  tracks or would track into the distribution, one folder for each checkout, and installs the
  packages there. One run at a time uses the distribution; the next one says whom it waits for.
- In one checkout, one run at a time makes the pictures of a platform, `bun run check` included, and
  the next one waits for it. `build/pictures/<platform>/` holds what the last one made.
- A new picture that cannot be read is named as `unreadable`, and then `--accept` accepts nothing. An
  accepted one that cannot be read fails every run, also one of another page.
- `wsl -d my-ubuntu -- bash tools/pictures/setup-linux.sh` installs the versions of `versions.json`
  there. Run it again when that file changes. Everything stays below `~/.local/share/pickman`, and
  `. tools/pictures/linux-env.sh` puts it on the PATH of a shell. Removing that folder removes it all.
  Behind it, `bun`, `flutter` and `browsers` name what to install, and Bun comes with each of the other two.
- To install a browser for Playwright on Windows, set `PLAYWRIGHT_SKIP_BROWSER_GC=1`: without it,
  Playwright removes browsers that other projects on the machine may use.

## Tokens and DESIGN.md

- Every step of a token name stands on the word list in `tools/generate/token-words.ts`. A new
  name is added there first; a name of digits only or a word reserved in Dart or Rust is refused.
- The pairs of colours whose contrast is measured stand in `tools/generate/rules/tokens-contrast.ts`,
  as the spec lists them. A colour that is refused gets another value, never a lower minimum.
- `DESIGN.md` is generated in part, so it has no line that says so: `bun run generate` writes
  `colors`, `typography`, `rounded`, `spacing` and `springs` of its front matter. `motion`,
  `components` and the text are written by hand, and every value in those two groups has to be the
  value of a token.

## Contracts

`tools/contracts/` is the kit's own reader of `design/components/` and `design/gallery/`. The check
and the generator refuse the same things in the same words: what breaks
`design/component.schema.json`, a name that does not exist, a name that a language reserves, and a
colour that cannot be read on what it stands on.

- `readContracts()` in `read.ts` gives every contract, typed, in the order of the names, and
  `readDesign()` also gives the examples and the refusals. `readContract(raw)` reads one that stands
  elsewhere, such as `tools/contracts/test/every-form.json`, which uses every form of the schema.
- `branches(value)` in `value.ts` lists the branches of a value: `{ axes: [{ axis, entry }], end }`.
- `sections(platform, render)` in `sections.ts` writes a generated list with one section for each of
  the 26 names of `names.ts`. `{ comment }` as a third argument writes the marks in another language
  than one with `//`.
- `platforms` has one line for each platform, with an empty line between them. A branch that builds
  one platform changes only that line.
- A part with a `line` says its `lineWidth` too, so that no platform writes one itself.
- A part of a component is named in a case only when it stands in `parts`, a trigger too. A part of
  another component also needs the contract of that component.
- A text is measured on the fill of its own part, or without one on the part that `on` names. A
  part with `on` and without a text needs 3:1 in every branch that gives it a fill or a line, so a
  mark that is not drawn at rest has no colour there.
- Where a contract leaves open what a text stands on, every reading is measured: each kind of entry,
  also one without the field that the fill runs along, an enum without a value, and the opacity of
  the parts. When only one is meant, the colour says so with a map along `entry` or that field, or
  the enum gets a `default` or `required`.

## Layout and layers

```text
design/          the values: tokens, vectors, contracts, gallery examples, icons, words, fonts
tools/           generator and checker, without npm packages; galleries, pictures, compare, release
docs/components/ generated documentation pages
web/svelte/      @pickman/svelte      web/gallery/
flutter/pickman/ pickman              flutter/gallery/
rust/crates/     pickman-tokens, pickman-behavior, pickman-egui      rust/gallery/
```

On every platform the code has three layers: **values**, **behaviour**, **components**. An
import points only from a later layer to an earlier one, never back: components may read
behaviour and values, behaviour may read values, values read nothing. A component may use
another component, but never in a circle. In Rust the three layers are three crates, because
Ryuzi's terminal program needs the first two without egui. In the web and Flutter packages
they are the folders `tokens`, `behavior` and one folder per component; `theme` and `shared`
count as components.

## Names

A token is written once and reaches every platform under its own rule. `color.primary.text`
becomes:

- `--pm-color-primary-text` in CSS,
- `PmColors.light.primaryText` in Dart,
- `Colors::LIGHT.primary_text` in Rust.

The groups `space`, `radius`, `control`, `breakpoint`, `opacity`, `text`, `shadow` and
`motion` follow the same rule, with `BASE` or `base` where the colours have `LIGHT` and `DARK`.
Dart classes start with `Pm`, CSS variables with `--pm-`. A component, its options, parts,
variants and sizes have the same name on every platform, in each language's own form. In code
the accent is called `primary`, because `accent` means a hover fill in shadcn/ui.

Every generated file opens with `Generated by bun run generate. Do not edit.` as a comment of
its language. JSON has none, so the copies of the contracts in `flutter/gallery/assets/contracts/`
stand without it.

## Fonts

Inter and JetBrains Mono are cut from their official releases by `design/fonts/cut.py` and
committed in the packages; `design/fonts/README.md` says how to run it again. Never change a font
file by hand: the tests in `tools/fonts/` compare each one with `design/fonts/cut.json`, which the
command writes.

## Language

Text and names in this repository are in English. Prose is in British English, names in code
in American English (`color`, `behavior`, `gray`), because that is what the languages
themselves use.

## Rules that are easy to break

- **Two worktrees never share a Cargo `target` folder.** Each worktree builds its own, so that
  two branches cannot overwrite each other's artefacts. Nothing sets `CARGO_TARGET_DIR` to a
  folder outside the worktree it is building.
- **After taking in another branch, run `bun run generate`.** Two branches may have changed
  different lines of the same generated file.
- **Never mend a conflict in a generated file by hand.** Take either side, then run
  `bun run generate` and commit what it writes.
- **A file with code from another project names that project in its first lines**, and the
  project stands in `THIRD_PARTY_NOTICES.md` with its notice.
- Generated files are committed. The check compares them byte by byte with what the generator
  writes.
- Text files have LF line ends, settled by `.gitattributes`, also on Windows with
  `core.autocrlf=true`.
- No colour, type, spacing, radius or duration value stands in the code of a component: it
  comes from a token or from the component's contract. When one is missing, that is a question
  about the design, not a value to invent.
- Nothing is published to a registry, and publishing is switched off in every package. The kit is
  under the MIT licence, whose text stands in the nine `LICENSE` files. `package.json` and
  `Cargo.toml` of a package that holds the fonts say `MIT AND OFL-1.1`, because the fonts have a
  licence of their own.

## The point that a step strikes

`press`, `hold` and `hover` strike a part alike on the three platforms. The trials stand in
`web/gallery/tests/runner/steps.spec.ts`, `flutter/gallery/test/cases/strike_test.dart` and
`rust/gallery/tests/it/trials/strikes.rs`.

- They strike a point of the part itself, the middle first: a scrim beside its card, also when the scrim
  stands around the card and does not get the press itself.
- A part that is full of what stands inside it, or that takes no pointer, is struck in its middle.
- One that lies wholly under another part is a fault that names that part.
- egui does not know what stands inside a part. There, whatever lies within its place in the same panel does.

## Icons and the text size

An icon, and a Spinner with its ring, grow with the text of the user on every platform. The size in a
contract is the one at 100%. egui does so by its zoom factor.

- `tools/generate/look/grows.ts` says which sizes of a contract these are: every length of Spinner, and the
  `size` of a part called `icon`, `spinner`, `chevron`, `check` or with a name that ends in `Icon` or `Spinner`,
  unless the part has a fill, a line, a radius or a text of its own. So an icon is a part of its own in a
  contract, under such a name. The look files then hold `rem` on the web and `* iconScale` in Flutter.
- `<Icon>` and `PmIcon` grow by themselves, and a number given to them is the size at 100%. An `svg` or an
  `img` that an application gives to a Button fills the place of the icon.
- A part draws its icon so that it grows once, and that part alone gives the size:
  - web: the class of the part, such as `pm-button-icon`, has the size. The part is a grid, as in Button:
    `display: grid; grid-template: 100% / 100%; flex: none`. A plain `<span>` has no size, and in a block the
    icon stands 1 px too low. `<Icon width="100%" height="100%">` or
    `<Spinner aria-hidden="true" style="width: 100%; height: 100%">` in it fills it;
  - Flutter: `SizedBox.square(dimension: look.iconSize(…), child: FittedBox(child: icon))`, and
    `spinnerRing(theme, look.spinnerSize(…))`. Never `PmIcon(…, size: look.iconSize(…))`, which grows twice;
  - egui: `paint_icon(ui, icon, place, color)` or `spinner_ring(ui, place, color)`, with a `place` as large as
    `look::icon_size(…)` or `look::spinner_size(…)`.
- What holds an icon grows with it or has room for it at 200%. The sweeps of the web and of Flutter find an
  icon of the kit or a Spinner that does not grow, that grows more than the text, or that is larger than its
  part and lies over what stands beside it.
- A drawing that is no icon, such as the mark in a Checkbox, keeps the size of its box, and has lines of its
  own: the sweep of the web takes the lines of the icon `check` for that icon.

## The documentation pages

`tools/generate/writers/docs.ts` writes one page for each contract, built or not, into
`docs/components/`, and the same page into the folder `docs` of `web/svelte`, `flutter/pickman` and
`rust/crates/egui`. Its helpers stand in `tools/generate/docs/`, one file for each section. Never change a
page by hand: change the contract or the example, and run `bun run generate`.

- The example of a language is what stands between the two marks of `example.svelte`, `example.dart` or
  `example.rs` in the folder of the component in each gallery. The indentation that all of its lines share
  goes away. A file without one of the marks, or with nothing between them, stops the generator.
- While a contract says `true` for a platform and that file is not there, the page says "Its example is
  missing" and names the file. `bun run generate` goes on, because the look of a component is generated
  before anybody can write its example.
- Below the heading of its language is the only place where a page says whether a platform is built. So
  branches that build the platforms of one component side by side merge without a conflict. Keep it that way.
- A text of a contract, also the reason of a platform, is plain text with code between backticks. The writer
  escapes what Markdown would take for its own, such as a tag, emphasis, a link or the end of a cell.
- How a language takes a content, a text or an event is asked of what makes its types: `wayOf` and
  `pieceOf` for Svelte, `typeOf` for Dart, `modelOf` for Rust. Never write such a way down a second time.
- `tools/generate/docs/test/to-come.ts` holds short trial contracts of components to come, and
  `to-come.test.ts` reads their pages. A form that a page gets wrong belongs there first.

## The release

`bun run release <version>` starts on a clean `main` whose check is green. It makes one commit with the
version in every manifest and lock file, the tag `v<version>` on it, and the tag `svelte-v<version>`,
whose root is the built Svelte package. When a step fails, everything is as before. It never pushes:
the last line of its output does, and the user runs that line.

- Try it only in a throwaway clone, because all worktrees share one set of tags. Its tests do so, with a
  stub for the check.
- `exports` in `web/svelte/package.json` point at the sources. `tools/release/svelte.ts` works out those
  of the built package, whose scripts stand in `dist/src/` and whose types in `dist/types/`. A file
  called `*.test.ts` or `*-of-a-test.ts` stays out of it.
- A new file that carries the version of the kit gets a line in `PLACES` of `tools/release/version.ts`.

## The three platforms side by side

`bun run compare [page]` makes fresh pictures of the three galleries in scale 2, all on the machine it runs
on, and writes `build/compare/index.html`, whose path is the last line it prints. It accepts nothing and
changes nothing that git tracks. It ends with 1 when a platform breaks down or a picture is missing, and
still writes the page with all the others.

- `tools/compare/rows.ts` decides what stands where, `page.ts` writes it down, and `page.css` is its look.
  Examples are paired by their names. A component gets its rows as soon as one platform has built it; until
  then the page only names it, unless it is asked for.
- A place without a picture says why: the reason in `platforms` of the contract, or the platforms that `only`
  names. A page without a contract, such as `tokens`, is "Not built yet." where a platform has no picture of
  that page at all. Everything else that is missing is a fault, stands at the top of the page and in the
  output: also an example that one platform has lost or calls by another name.
- The pictures of an example always have one scale, whatever is chosen on the page. Each is cut to what differs
  from the colour of its corner, and the numbers beside its name are the size of that, in px of the window.
  They hold shadows and soft edges too, so half a px more may be a place between two pixels and no other size.

## The three applications outside the repository

`bun tools/outside/run.ts path` copies the applications of `tools/outside/` to a folder outside the
repository and points them at the packages of this checkout. With `v0.1.0` they take the packages of that
tag, the Svelte one from `svelte-v0.1.0`, and with `svelte-v0.1.0` only the Svelte application is built. A
tag comes from this repository, or with `--from github` from there. Each application is built, a test
presses its Button and looks at its Switch, and its window opens. Then the command lists what the kit adds
to each, and to a package that has nothing yet, because what an application has already does not show in its
list. It ends with 1 when that is more than the spec allows.

- `bun run check` does not run it, because it takes four to eight minutes, and the network the first time. Run
  it with `path` after a change to a manifest, to the `exports`, or to what a package needs. Run it at the tag
  of each release, before that tag is pushed.
- The check reads the formatting of these sources, but not their types: they need the package that they get
  outside. There the command reads them, with `svelte-check`, `flutter analyze` and `cargo`, where a warning
  is a fault too.
- No version stands in `tools/outside/`. The manifests are written with those of `package.json` and
  `rust/Cargo.toml`, and with what `flutter create` gives.
- `tools/outside/flutter/lib/both.dart` exports Material and the kit. It is a fault as soon as both have
  one name.
- The folder is `pickman outside …` in the temporary folder of the system, one for each checkout, with about
  3 GB. It stays, so that the applications can be opened, and the next run empties it. Pub and Cargo also keep
  what they took from a tag in their own caches.

How an application writes the packages of a tag of this repository:

```text
package.json   "@pickman/svelte": "git+ssh://git@github.com/alfin-efendy/pickman.git#svelte-v0.1.0"
pubspec.yaml   pickman: { git: { url: "https://github.com/alfin-efendy/pickman.git", ref: v0.1.0, path: flutter/pickman } }
Cargo.toml     pickman-egui = { git = "https://github.com/alfin-efendy/pickman.git", tag = "v0.1.0" }
```

- Nobody needs a sign-in for them, because the repository is public. A commit of it was taken so by Bun, Pub
  and Cargo. No tag stands on GitHub yet.
- Bun also takes `github:alfin-efendy/pickman#…` or an address with `https`, and then asks GitHub for an
  archive, without the sign-in of git. The address with `git+ssh` it gives to git, which tries https first and
  then ssh. The command writes that one, which works for a private repository too.
- Where git needs a sign-in all the same, it has to know the user without asking, as after
  `gh auth setup-git`. Else the command ends with the reason and opens no window. An ssh that git is told to
  use, as in `core.sshCommand`, stays the one that is used. Cargo takes the sign-in of git with
  `CARGO_NET_GIT_FETCH_WITH_CLI=true`, which the command sets.
- A trial tag is made by `bun run release 0.0.1-try` on the `main` of a throwaway clone. Keep it there: on
  GitHub a ruleset lets nobody change or delete a tag `v*` or `svelte-v*`. When the tag of a version is not
  on GitHub, `--from github` prints a line that pushes it alone. Only the user runs it.

## GitHub

`ci.yml` runs the checks for each pull request, for `main` and when somebody starts it, in jobs that run side
by side, and ends in the job "CI Gate". `pictures-egui.yml` runs `bun run check rust` on Windows for `main`,
and `ios.yml` runs the cases of Flutter in an iPhone when somebody starts it. `security.yml` looks for what is
unsafe and ends in the job "Security Gate". A push to another branch starts nothing.
`tools/repository/workflows.test.ts` reads the four files.

| Job | What it runs |
|---|---|
| Plan | `tools/ci/plan.ts`: which jobs the run needs, and in how many shares |
| `static` | the parts `design` and `quality`; of every platform the formatting and the layers; the types of the web and Flutter, the options of the web and Rust, and the versions of Flutter and Rust |
| `tools` | `20-web-versions` and `23-web-tests` |
| `browser` | `24-web-browser` |
| `flutter` | `33-flutter-tests` |
| `rust` | `42-rust-clippy` and `43-rust-tests` |
| `pictures` | `26-web-pictures` and `35-flutter-pictures` |
| `pictures-egui` | `45-rust-pictures`, on Windows, for pull requests and runs by hand, while the repository is public |
| `rest` | the checks that no job takes; only while there are any |
| CI Gate | `tools/ci/gate.ts`: every job that had to run has passed; then the join of the records |

- `tools/ci/jobs.json` gives each check its job. A job that is split has two numbers of shares there: one for
  a public repository, as this one is, and one for a private one. A check that it does not name runs in `rest`.
- A pull request that changes only `docs/specs/` runs the part `design` alone, and one that changes only one
  of `web/`, `flutter/` or `rust/` besides runs the static checks, the tool tests and the jobs of that platform.
  A file in a folder `contracts/` or `mockups/` of a spec selects everything, as every other change does.
- A push to `main` runs `static` and builds the Rust workspace with its tests, and no test. It saves the
  caches of the tools and of that build, which every other run reads and does not save.
- A run that is started by hand runs everything. Such a run on `main` is the complete check that a release
  waits for.
- CI Gate is green only when every job that had to run passed and the join found every case: each share that
  writes records offers them, and the gate runs `bun run check <parts> --join` on all of them together.
- A job that fails ends its log with the `bun run check --only <check>` command that repeats each check that
  failed, with its share.
- Every job that runs a check sets `PICKMAN_EVERY_TOOL=1`, so that a test whose tool is missing fails.

`security.yml` runs for each pull request, for `main`, every Saturday at 01:30 UTC and when somebody starts it:

| Job | What it runs |
|---|---|
| Plan | `tools/ci/plan.ts --workflow security`: whether the dependencies are scanned, and whether CodeQL runs |
| `dependencies` | OSV-Scanner for the three lock files, and cargo-deny for the licences, the sources and the yanked versions of the crates |
| `secrets` | Gitleaks for every file, and for the commits that a pull request adds; in every other run for the whole history |
| `workflows` | zizmor and actionlint for every workflow file |
| `semgrep` | Semgrep for TypeScript and Rust; it has no rules for Dart or Svelte |
| `codeql` | CodeQL for TypeScript, Rust and the workflows, while the repository is public |
| Security Gate | `tools/ci/gate.ts`: every job that had to run has passed |

- A pull request and a push scan the dependencies only when they change a lock file, a package manifest,
  `osv-scanner.toml`, `rust/deny.toml` or `security.yml`. So a new advisory blocks no change that has nothing
  to do with it. Saturday and a run by hand always scan them.
- A published vulnerability fails. Raise the version. Only when no mended one exists, accept it in
  `osv-scanner.toml`: `id`, a `reason` that says why it does no harm here, and `effectiveUntil`, the date on
  which somebody looks at it again, six months ahead. After that date it fails, and is then mended or
  accepted anew.
- That file is the only list of accepted advisories, because cargo-deny fails for none. The licences that a
  crate may have stand in `rust/deny.toml`.
- `secrets` and `workflows` run every time. The log of Gitleaks names the file, the line and the commit of a
  secret, and never its value. A secret that a later commit takes away still fails: take it back where it was
  given out, and take the commit out of the branch.
- A finding of Gitleaks that is no secret is accepted in `.gitleaks.toml`, with its rule, its value, its one
  file and a `description` that says why. `secrets.test.ts` refuses an entry that reaches further.
- `semgrep` runs every time. In a pull request it fails only for a finding that the base does not have. For
  `main`, on Saturday and by hand it lists every finding and passes. A finding that does no harm is accepted
  in the code: a comment `nosemgrep: <id of the rule>` on its line or the line before it, beside the reason.
  It reads `*.ts` and `*.rs` only. Its log names the file, the line and the rule of a finding, and never the
  code or the message of the rule, which may quote it: a finding may be a secret, and anybody can read the log.
- The rules of Semgrep may not be passed on, so the repository holds none: the job loads `p/default`,
  `p/typescript` and `p/rust` when it runs, and fails when it cannot. It leaves out
  `detect-non-literal-regexp`. Its image comes from `versions.json`, by its digest.
- `codeql` is skipped while the repository is private, and Security Gate accepts that only then. It alone has
  a permission of its own, `security-events: write`, and an action outside `actions/`, `github/codeql-action`.
  A ruleset settles what a finding of it blocks: an error, and a security alert that is high or critical.
- A scanner that read nothing fails its job: `tools/security/scanner.sh` asks whether it names what it was
  given. The same file downloads a scanner and compares it with the SHA-256 in `versions.json`.
- A job that fails ends its log with the command line and the version of its tool. Any machine with that tool
  repeats it in the root of the repository. `codeql` has no command line to print.

For all workflows:

- No version stands in a workflow: a tool gets its own from `versions.json`, and an action stands there by its
  commit. Every job has a time limit, because all repositories of the account share 20 jobs at once, and one
  that hangs takes the place of another.
- When a picture is new or differs, the run fails and offers `new`, `accepted` and `difference` as a
  download: `pictures-from-<job>-<share>` from `ci.yml`, `pictures-egui` from `pictures-egui.yml`.
- The check has to pass on Linux without Node. `tools/patches/` holds one patch for that: TypeScript asks Bun
  for something that only Node has. `bun install` puts it in place. After a new version of TypeScript, make it
  again with `bun patch typescript`: `dependencies.test.ts` fails while the two versions differ. Without the
  patch, `22-web-types.test.ts` fails too, but only on Linux and only where there is no Node.
- Where there is a Node, Bun starts `tsc`, `svelte-check`, Prettier and Playwright with it. So every job of
  `ci.yml` that runs a check takes the one of the runner away first.
- A workflow takes `GITHUB_ACTIONS` out of the environment of the check, because Bun then writes the names of
  the test files in another way than `23-web-tests.ts` reads them.
- `.github/dependabot.yml` asks for new versions each Saturday, with at most 5 open pull requests for each
  ecosystem. A new version has to be 7 days old, but a mended vulnerability does not wait. GitHub mends no
  vulnerability of a Bun package by a pull request, and raises no alert for an action that stands by its
  commit. So raise both by hand when Saturday is too late. `tools/repository/dependabot.test.ts` reads the file.
- Dependabot leaves out four packages of Bun. They are raised by hand, in `package.json` and `bun.lock` and
  with what has to change with each:
  - `svelte`: `svelte.newest` in `versions.json`;
  - `svelte-oldest`: `svelte.oldest` in `versions.json`, `peerDependencies` in `web/svelte/package.json`, the
    version in `README.md`, and the one that `packages.test.ts` and `dependencies.test.ts` in `tools/repository/`
    ask for;
  - `@playwright/test`: `playwright` and the revisions of `browsers` in `versions.json`. A new browser may
    draw other pictures;
  - `typescript`: the patch in `tools/patches/`, as above.
