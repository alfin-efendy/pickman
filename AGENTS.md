# Working in this repository

pickman is one UI kit for Svelte (web), Flutter (phones) and egui (desktop). One set of values,
one set of names, one motion, on three platforms. The spec and the tickets stand in
`docs/specs/`. `DESIGN.md` is the readable half of the design.

## Commands

Bun is the only JavaScript runtime. Every command runs from the root of the repository.

| Command | What it does |
|---|---|
| `bun install` | installs what the checks need; nothing reaches a user of the kit |
| `bun run generate` | turns `design/` into the generated files of every platform, and prints the path of each file that changed |
| `bun run check [design\|web\|flutter\|rust]` | the one entrance for every check: formatting, types, layers, contracts, generated files, vectors, cases and pictures |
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

## The check

`bun run check` runs the parts `design`, `web`, `flutter` and `rust`, and lists every failure with
its place and its reason. A missing tool is a failure too. With a part behind it, it runs that part
only. It ends with 0 when nothing failed, with 1 and the list when something did, and with 2 when
it was asked for something that is no part.

- A check is one file in `tools/check/checks/` that exports `part` and `run()`, and is found by
  its folder. `run()` is given `{ root, versions }` (`CheckInput` in `tools/check/types.ts`) and
  gives `{ failures: [{ place, reason }], notes: [text] }`. A note is printed under its part and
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
- A test that calls a tool which may be missing is written with `testNeeding("flutter")` from
  `tools/check/needs.ts`. Without the tool it shows as skipped, under a name that says which one is
  missing.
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
- Nothing is published to a registry. Every package is marked "All rights reserved" and
  publishing is switched off.

## egui components and their contracts

`tools/generate/writers/look-egui.ts` writes these files from the contracts that have `"egui": true`.
Its helpers, and what its tests share, stand in `tools/generate/look/egui/`.

- `rust/crates/egui/src/components/<component>/look.rs` holds the enums, the entries such as
  `TabsItem`, the events and the answer such as `ButtonEvent` and `ButtonAnswer`, the numbers, the
  movements such as `CONTROL_SCALE_MOTION`, and one function for each property of a part, such as
  `control_fill(colors, variant, state)`. A function asks only for what its value depends on and gives
  `Option` where a value can be `none`. A text is a `TextStyle`, which the theme lays out. The component
  names the file with `#[rustfmt::skip] pub(crate) mod look;`.
- `States`, `Choices`, `Movement`, `Content` and `IconOption` stand in `shared/look.rs`. An application
  finds the last two at the root of `pickman_egui`.
  Hand a function every state that holds: it takes the last one that the value names.
- `rust/crates/egui/src/components.rs` is the list that `pickman_egui` exports.
- A component has `new(…)` with the required options in the order of the contract and then the value
  that changes as `&mut`, a method for every other option, and `show(ui)`. The main content is the
  closure of `show(ui, |ui| …)`; `open` and other contents are methods. A component whose value is a list
  while `multiple` is on also has `multiple(…)` beside `new(…)`. `show` pushes each event into the
  answer in the order in which the contract expects it; an event of an entry carries its part, such as
  `row/copy-path`.
- `rust/gallery/src/mounts.rs` calls each component with every option of its contract, so one that
  forgets an option does not compile. `47-rust-options.ts` names an option that `new` does not take,
  and a main content that `show` does not take.
  `COMPONENTS` lists the mount, the first example and the fixtures of each. Its `mount` is None when
  only a fixture can show the component. A value that changes is written back into the options; `open`
  and any further one is given to the component only when the options hold it.
- A person writes, for each built component, `rust/crates/egui/tests/it/<component>.rs`, and in
  `rust/gallery/src/components/<component>/` the file `example.rs` with `pub fn example(ui)` and one
  file for each fixture with `pub fn <fixture>(ui, options, emit)`.
- For Toast the mount gives the `ToastHandle` of `Toaster::toast(ctx, …)`. It is called once, not in
  every frame, and `emit_toast` tells its events.
- The tests of the writer build what it writes in small workspaces below `rust/target/look-egui/`.

## The theme and the gallery of the web

- `<Theme>` writes every token as a variable into the head of the page. A stylesheet reads
  `var(--pm-color-primary-text)`; `getTheme()` is for what a stylesheet cannot reach: `mode`,
  `reduced`, `colors` and `words`. The theme stands in the context of Svelte, so nothing of it stands
  in a module, where two pages of one server would share it.
- Colours fade with a CSS transition. A change of `mode` or `primary` brings every fade of a colour to
  its end, so a component does nothing for it. What changes a position, a size or a scale never uses
  a CSS transition, which does not know `reduced`: it uses `moving(start, "place")` or `looping(…)`
  of `web/svelte/src/theme/`. A component calls these and `getTheme()` while it starts, never later.
- `web/svelte/src/tokens/values.ts` holds the tokens for TypeScript, with the springs, the curves and
  the durations that `moving` and `looping` take.
- A page of the gallery is one folder in `web/gallery/src/pages/`, whose `index.ts` gives its
  examples; one that moves for ever says so with `moves: true`. The server of the gallery renders each
  page before the browser takes it over, so a page may not need JavaScript to show its texts.
- A browser test takes `test` from `web/gallery/tests/gallery-server.ts`, and gets the address of a
  running gallery as `gallery`. `IN_EACH` in `web/gallery/playwright.config.ts` names the tests that run
  in three browsers; the others run in Chromium.
- Stack blocks with margins in the gallery, not with grids inside grids: WebKit took 17 seconds for a
  page of seven levels.

## Svelte components and their contracts

`tools/generate/writers/look-svelte.ts` writes three files from the contracts that have `"web": true`.
Its helpers, and what its tests share, stand in `tools/generate/look/svelte/`.

- `web/svelte/src/<component>/look.ts` holds `ButtonOptions`, the types of the choices and of the
  entries, such as `ButtonVariant` and `DropdownMenuAction`, and `buttonDefaults`, `buttonMotion` and
  `buttonNumbers`. The defaults within an entry or a group have the name of its type, such as
  `dropdownMenuActionDefaults`. The `transition` of a movement goes to the behaviour layer as it
  stands. `reduced` says what stays of it under reduced motion.
- `look.css` beside it holds every value of the parts, in the cascade layer `pickman`. The component
  imports it with `import "./look.css"` and gives a part the class `pm-button-control`. The outermost
  element also gets the class `pm-button`; without it, the outermost part counts as that element, and
  one component inside another of its kind takes the values of the outer one.
- The outermost element carries the attributes: `data-variant="outline"`, `data-pressed="true"`,
  `data-state-pressed`, `data-choice-selected`. An option that is neither a choice nor yes or no is
  `data-icon="set"`, or has no attribute. A state counts as soon as its attribute is there, and Svelte
  writes `data-state-pressed="false"` for `false`, so give `undefined` instead.
- The part of an entry in a list carries `data-entry` with its kind, `item` where a list has only one
  kind, and the attributes of its own fields, states and choices. Inside it, only these count. The
  options of the component still come from the outermost element. No entry stands inside another one.
- Code reads a scale and an `offset` from a variable, such as `--pm-button-control-scale`, and the
  smallest press area from `--pm-button-press-area`. Neither the line nor the shadow of a part takes
  room: both are its `box-shadow`. `look.css` has no transitions; the component starts them.
- A component takes `Props<ButtonOptions>` and writes `{...rest satisfies Rest<ButtonOptions>}` on its
  outermost element, both from `shared/rest.ts`. An option that it forgets is then an error that names
  the option. `28-web-options.ts` fails for a component without that line.
- `web/gallery/src/every-option.svelte` uses every option of every built component. A content is a
  component of its own there, such as `<CardFooter>`, and stands in `CardOptions` as `footer?: never`.
  The main content stands between the tags, beside a trigger as `<DialogContent>`. `wayOf` in
  `types.ts` settles which is which.

## The theme and the gallery of Flutter

- A widget reads `PmTheme.of(context)` in its `build`, never earlier: there it gets the text scale
  and the two settings for reduced motion that are in force where it draws.
- What moves stands in `flutter/pickman/lib/src/theme/`: `MovingValue` and `LoopingValue` for
  numbers, and `MovingColor` for a colour that fades. `MovingColor` takes the `colors` of the theme
  with each target and jumps when they are others, so that a change of `mode` or `primary` never
  fades. `boxShadow()` turns a shadow of the tokens into one that Flutter draws alike.
- A page of the gallery is one `GalleryPage` in the list of `flutter/gallery/lib/pages.dart`. An
  example that moves for ever says so with `moves: true`.
- `flutter/gallery/test/flutter_test_config.dart` loads the fonts of the kit for every test there.
  The tests in `flutter/pickman` run without them and draw letters as boxes.

## The theme and the gallery of egui

- A component of `pickman-egui` reads everything from `Theme::of(ctx)`: `colors`, `space`, `radius`,
  `text`, `shadow`, `motion`, `mode`, `reduced` and `words`. `format(style, color)` gives a text its
  font, its weight, its line and its tracking. It never writes to the style or the fonts of egui,
  because these belong to the application.
- What moves goes through `moving` or `looping` of the module `theme`, never through an animation of
  egui, and gives them an `Id` that stays the same from frame to frame. `Kind::Place` jumps under
  reduced motion, and `Kind::Look` does not.
- `rust/gallery` is a library with a small program. A page is one file in `rust/gallery/src/pages/`
  and one entry of `PAGES`; an example that never rests has `moves: true`.
- A page is one column of 720, as in the other two galleries. An example that is written by hand and is higher
  than 800 in it gets a window in `window_of` of `pages.rs`, so that its picture shows all of it.
- The tests of a page stand in `rust/gallery/tests/it/`. `open("tokens --mode dark")` in `window.rs`
  opens the gallery as the command line does, without a screen.

## Flutter components and their contracts

`tools/generate/writers/look-flutter.ts` writes three things from the contracts that have
`"flutter": true`. Its helpers, and what its tests share, stand in `tools/generate/look/flutter/`.

- `flutter/pickman/lib/src/<component>/look.g.dart` holds the enums and the entry classes, such as
  `PmButtonVariant` and `PmTabsItem`, `ButtonDefaults` with the default of each option, and
  `ButtonLook(theme.colors, theme.text, theme.iconScale)`. Its methods are named after a part and a property, such as
  `controlFill(variant: …, states: …)`, and ask only for what that value depends on. They give the
  value for `touch` and `compact`, and null where a value is `none` or left out. Movements are
  constants such as `ButtonLook.controlScaleMotion`; two of one property also carry when they play.
- `LookState`, `LookChoice`, `LookText` and `LookMotion` stand in `shared/look.dart`. Hand a method
  every state that holds: it takes the last one that the value names.
- `components.g.dart` is the list that `pickman.dart` exports. From a component it takes `Pm<Name>`
  out of `<component>/<component>.dart` and the names with `Pm` out of its look file. For Toast these
  are `PmToaster` and `PmToastHandle`, whose `update` takes the same options as `toast`.
- `flutter/gallery/lib/mounts.g.dart` calls each component with every option and every event of its
  contract, so one that forgets an option does not compile. It names two kinds of files that a person
  writes in `flutter/gallery/lib/components/<component>/`: `example.dart` with
  `Widget example(BuildContext context)`, and `<fixture>.dart` with
  `Widget <fixture>Fixture(Map<String, Object?> options, Emit emit)`.
- A content or a focus node is a parameter of the mount, and one inside an entry a function of that
  entry. Where one is required, `MountedComponent.mount` is null and only a fixture shows the
  component.

## The point that a step strikes

`press`, `hold` and `hover` strike a part alike on the three platforms. The trials stand in
`web/gallery/tests/runner/steps.spec.ts`, `flutter/gallery/test/cases/strike_test.dart` and
`rust/gallery/tests/it/trials/strikes.rs`.

- They strike a point of the part itself, the middle first: a scrim beside its card, also when the scrim
  stands around the card and does not get the press itself.
- A part that is full of what stands inside it, or that takes no pointer, is struck in its middle.
- One that lies wholly under another part is a fault that names that part.
- egui does not know what stands inside a part. There, whatever lies within its place in the same panel does.

## The cases in egui

`rust/gallery/tests/it/runner/` runs every case of every contract with `"egui": true`, straight from
`design/components/`. In `rust/`, `cargo test --package pickman-gallery --test it cases::button` runs
one component. `bun run check rust` names each case, and `build/cases/egui/<component>.json` holds what
became of it. The runner's own tests stand in `rust/gallery/tests/it/trials/`.

- `part(ui, "control", &response)` from `pickman_egui::shared` marks a part, in the `ui` it is drawn in.
  Its `response` is the one that takes the press and the focus and that a screen reader gets, because
  the runner finds all three by its id. What is not drawn is not marked. An application keeps no marks.
- `use_as(ui, "field", |ui| …)` from the same module stands around another component of the kit, in a
  fixture and in a component that brings one along. Its `control` is then `field.control`, and it does
  not count when a case asks for the component itself.
- Time stands still between the steps. It goes on in `wait` and `hold`, before a step whose part cannot
  be seen yet, and after the last step, there only while something moves. A request for a frame after up
  to 100 ms counts as moving. A longer one is a timer, which stands still, also in its last 100 ms. A
  movement without an end has to go through `looping`.
- The step `focus` goes there with Tab, so `focused_via` tells it from a click. What Tab leaves out, such
  as a radio that is not chosen, is given the focus behind a key and without a pointer.
- AccessKit announces nothing because of its role: a `Status` or an `Alert` needs `set_live` as well.
- `spinner_ring(ui, rect, color)` from `shared` draws the ring of Spinner, which is not announced, for a
  component that is busy.
- `tools/generate/writers/cases-egui.ts` writes the pages of the components into
  `rust/gallery/src/pages/components.rs`, from `design/gallery/`. The first example comes from
  `example.rs`, where the documentation takes what stands between `// example` and
  `// end of example`. An example with steps shows its start there, in the window and the text size of
  the gallery; its picture shows the steps.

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

## The cases on the web

`web/gallery/tests/cases.spec.ts` runs every case of every contract with `"web": true`, straight from
`design/components/`, in Chromium and with both Sveltes of `versions.json`. In `web/gallery`,
`bun run playwright test cases --grep Button` runs one component. `bun run check web` names each case,
and `build/cases/web/<component>.json` holds what became of it.

- A component gives each part `data-part="control"` or `data-part="row/large"`, on the element that is
  drawn, takes the focus and is announced. `data-part` stands before `{...rest}`, so that a component
  that brings another one of the kit along can call it by a part of its own:
  `<Button data-part="close" />`. A name counts for the first element that has it.
- The nearest part around the focus has it, but not for an element that stands around only some of the
  parts in there: that one belongs to none. What stands in a part that the contract names, or in another
  component of a fixture, never counts for the part or the component around it.
- In a contract, a case names the part that takes the focus: a part of its own around the ring and the
  label of a radio, or the ring where that is the control itself. The focus on a button around both is not
  that of the ring here. In Flutter it is.
- `web/gallery/src/components/<component>/` makes a component a page of the gallery. `example.svelte`
  holds the first example between `<!-- example -->` and `<!-- end of example -->`. The others are
  mounted from `design/gallery/`, before their steps and in the text size of the page.
- `<fixture>.svelte` beside it is a fixture. It takes the options and the events of the component as its
  properties and hands them on. It writes `bind:checked` for each value that changes, because the runner
  reads an option only from its binding and an event only from its function. Every other component stands
  in an element with `data-use="field"`.
- An application calls a Toast and does not place it. So `components/toast/toast.svelte` stands in for the
  component: it takes the same properties and calls `toast(…)` with them.
- The page of a case has a clock of its own, which stands still between the steps. It drives timers,
  frames and CSS transitions. After the last step it goes on only while something moves. A movement
  that never ends has to be one of `looping()`, whose running loops do not count.
- A component that is gone leaves no timer and no frame behind, or the case fails.
- A live region has to stand on the page before its text comes; only an alert is heard at once.
- `test` from `web/gallery/tests/runner/kit-test.ts` is for what a case cannot say: `run` takes a case of
  one's own, and `open` gives the page, in which `stage.wait(350)` lets time go on.
- Without a colour for its line, a part is a drawing. Its `lineWidth` is also a variable, such as
  `--pm-spinner-track-line-width`.

## The cases in Flutter

`flutter/gallery/test/cases_test.dart` runs every case of every contract with `"flutter": true`, from
the copies of the contracts that `tools/generate/writers/cases-flutter.ts` puts into the assets of the
gallery. In `flutter/gallery`, `flutter test test/cases_test.dart --name Button` runs one component, and
`flutter test integration_test -d windows` runs them all in real time. `bun run check flutter` names
each case, and `build/cases/flutter/<component>.json` holds what became of it.

- `Part('control', child: …)` from `shared/part.dart` stands around all that a part is: its
  `Semantics`, its focus and what is drawn. Where a component brings another one of the kit along, a
  name counts for the outermost part that has it. The focus of a part inside it that the contract names,
  or of another component in a `Use`, is not the focus of the part. A `Focus` around some of the parts in
  there, and not around all, counts as theirs.
- A fixture puts each other component into `Use('field', child: …)` from `flutter/gallery/lib/use.dart`.
  Whatever stands in a `Use` is left out when a case asks for the component itself, and so is a part that
  has a role of its own under `access.parts` in the contract.
- No time passes between two steps. A step waits only while something moves, until its part can be
  seen, and after the last step all motion ends. A movement that never ends has to be a `LoopingValue`.
- Hover comes from a `MouseRegion`. The hover of `FocusableActionDetector` stays off after a touch.
- `SemanticsRole.status` and `alert` are announced by themselves, and Flutter refuses `liveRegion`
  beside them. `SemanticsRole.comboBox` and `tooltip` throw in debug builds.
- `spinnerRing(theme, size)` from `spinner/spinner.dart` gives a component that is busy the ring of
  Spinner, which is not announced.
- A page of the gallery is made of the examples in `design/gallery/`. The first comes from
  `example.dart`, where the documentation takes what stands between `// example` and
  `// end of example`. An example with steps shows its start there; its picture shows the steps.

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

## The pictures and the sweeps of egui

`rust/gallery/tests/it/shown.rs` opens each example of a page alone: in its own window or one of 1200 by
800, with the gaps of its page, and after its steps, which the runner of the cases takes. The pictures and
two sweeps go over every page with it, so a new page needs no line there.

- `tools/pictures/egui.ts` starts the ignored test `pictures::make`. It draws with the software renderer of
  Windows, never with a graphics card. All motion has ended, and a loop of `looping` stands at its start.
- `sweeps::every_page_comes_to_rest` leaves out what has `moves`. It lets each later frame come that was
  asked for, such as the end of a toast, and then watches for more than a second that nobody asks.
- `sweeps::every_page_holds_at_twice_the_size` opens an example at a zoom factor of 2, 16,000 pixels high,
  because a page scrolls. What stands over the page does not scroll with it, so it opens the example in its
  own height too: every panel has to stand in the window there and to scroll to what it does not show.
- A text may end with an ellipsis in Button, Toggle, Toggle Group, Badge, a tab, a menu row and the closed
  Select, and in a Typography whose example sets `maxLines`. The sweep tells them by the name of the page, by
  `uses` of the fixture and by the role, so `part` and `use_as` have to stand where the contract says. A
  Typography in a fixture counts only when `about` of the fixture names the option behind it, before the next
  comma or full stop: "`hint` with `maxLines` 1".
- What the wheel brings into view is not cut. A text may be longer than its text field, but not higher. A
  second copy of a text in the same place, as in the pill of Tabs, counts only when screen readers get it too
  or when it ends elsewhere. egui paints no Label that is out of sight: the sweep then finds its node in the
  tree for screen readers, so a component that skips such a text itself still has to announce it.
- A text belongs to what stands around it in the same layer. A component that draws a part in a layer of its
  own, to scale it, ties the two with `ctx.set_sublayer`.
- `49-rust-sweeps.ts` names the page and the example. In `rust/`, `cargo test --package pickman-gallery
  --test it sweeps::every` runs both sweeps.
- The first example of a page is written by hand, so no step of it can be `set`.

## The pictures and the sweeps of the web

`web/gallery/tests/sweeps.spec.ts` takes every example of every page and finds one that does not rest,
that has no room for text at 200%, that cannot be read without JavaScript, or that its window does not
hold. In `web/gallery`, `bun run playwright test sweeps.spec --grep "spinner,"` runs one page and says
why. `tools/pictures/web.ts` pictures them all, in Chromium. A new page is found by both, and neither has
a list to change.

- Each looks at one example alone, through `openAlone` in `tests/sweeps/alone.ts`: in the page of the
  cases and on its clock, in a window of 1200 by 800 or its own, before its steps and after them. When
  the last step is a `hold`, the mouse stays down. An example that is larger than its window after its
  steps gets no picture and is named, until its `window` is large enough.
- An example with `moves` is pictured before any time has passed. When something has to enter first, such
  as a toast that is loading, a step `wait` lets it. A step `set` does not reach the first example of a
  page, because that is written by hand.
- To rest is to have no timer, no frame callback and no animation for a second. What comes once, such as
  the end of a toast, may take 30 seconds before that. An `<animate>` in an SVG counts when it has no
  end. All that moves for ever goes through `looping(…)`: the picture shows the start of another loop too,
  but not of one on a `::before`.
- A text and its lines have to grow with the text size, so both are in `rem`. It ends with an ellipsis only
  where section 1 of `components.md` lets it. The list stands in `tests/sweeps/texts.ts`, by the classes
  `pm-<component>` and `pm-<component>-<part>`: a text in the open list of a Select has to wrap. A
  Typography with `maxLines` may end with one on its last line. A second copy of a label may be cut, as in
  the pill of Tabs, when it is `aria-hidden`. The sweep knows `maxLines` by `data-max-lines="set"` on the
  outermost element.
- An ellipsis shows only in the element whose own lines hold the text, not in a flex box around it.
- A text stays inside whatever holds it, also where one sees no edge: a height is a `min-height`, or a
  second line lies over what stands below. Only in an area that scrolls may a row be longer than its box.
  No text lies on another one, unless something filled stands between them, as an open panel does. Look
  for yourself at a text near an icon or over a field: the sweep knows only where other texts lie.
- What is open in the top layer or `fixed` stands in the window as a whole, also at 200%: what is too long
  scrolls inside.
- What scrolls does not centre its content, or does so with `safe center`: when that is too long, nobody can
  scroll to its start.
- Without JavaScript an example has to show the same texts, names and colours as with it, before its
  steps. So a server renders what is open at the start, and no text waits for a script to fade in. A
  stylesheet may fade it in. The copy of a label in a pill, which is `aria-hidden`, may come from a script:
  a label counts in the colours that one sees, so the chosen one has to look chosen from the start. What
  only a script puts behind a text, such as the highlight of a row, may be missing when the text can be
  read without it. Clip the copy with `clip-path: inset(…)` or a box that cuts it off. The sweeps know no
  other shape.
- A trial page that breaks one rule stands beside each sweep, in `rest.spec.ts` and the others.

## The pictures and the sweeps of Flutter

`flutter/gallery/test/sweeps_test.dart` takes every example of every page and finds one that does not
rest, that cuts a text at 200% or overflows there, or that has a press area below 48 by 48 or two that
overlap. `flutter test test/sweeps_test.dart --name "spinner,"` runs one page and says why.
`tools/pictures/flutter.ts` starts `test/sweeps/make_pictures.dart`, which pictures them all. A new page
is found by both, and neither has a list to change.

- Each looks at one example alone, through `Alone` in `test/sweeps/alone.dart`: in a window of 390 by
  812 or its own, before its steps and after them. When the last step is a `hold`, the finger stays
  down. An example that is longer than its window needs a longer one, or its picture shows only the top.
- An example with `moves` is pictured before any time has passed. When something has to enter first,
  such as a toast that is loading, a step `wait` lets it. A step `set` does not reach the first example
  of a page, because that is written by hand.
- To rest is to ask for no frame for 5 seconds. What comes once, such as a toast that goes, may come
  before.
- A text has to grow with the text size: `RichText` does so only when it is given the `textScaler`.
- A text ends with an ellipsis only where section 1 of `components.md` lets it. The list stands in
  `test/sweeps/text.dart`, by the names of the components and, where only one part is meant, of that
  part: a text in the open list of a Select has to wrap. A Typography with `maxLines` may end with one
  on its last line. A second copy of a label may be cut, as in the pill of Tabs, when it is hidden from
  screen readers.
- A press area is where a press arrives, not what is drawn: a parent that is too small cuts it off. A
  control is what a screen reader can press, or what has a role that is pressed. What only leads to a
  control, such as a Label or a scrim, sets `excludeFromSemantics` and then counts as none.
- The press area of a small control reaches out of its edges and takes no room in the layout. Every
  example has room of 12 on each side in which such a press arrives, on its page and alone. A control
  that stands on `Pressable` gets it there also from a parent that is smaller, such as a `Row` that is
  as low as its Buttons. For anything else, whoever holds it owes that.
- In an Input Group, the Input and each text or icon hear their own press. One detector around the whole
  frame is reported as overlapping with the Buttons in it.
- A trial page that breaks one rule stands beside each sweep, in `text_test.dart` and the others.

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

## The shared parts of a control on the web

They stand in `web/svelte/src/shared/`. Button and Switch show how they go together. Each is called while
the component starts.

- `pressable({ … })` in `press.svelte.ts` is every control that is pressed. `{...press.control}` goes to the
  element that takes the focus, before `{...rest}`. It writes `data-state-hover`, `-pressed` and `-focus` and
  listens by itself, so an `onclick` of the application comes beside it and not in its place. `disabled` and
  `busy` are getters. Dimming with `data-state-disabled` is up to the control, because a Field dims once for
  all that stands in it.
- The press is the browser's `click`, which also comes from a key, a label and a screen reader, so a control
  is a `<button>` or a link. `keys: ["Space"]` is for what is not pressed with Enter.
- The focus line shows only when a key brought the focus. A press or a script that moves the focus does
  nothing for it. A `tabindex` stands on every control, because Safari then gives it the focus on a click.
  Before its scripts run, a control has the line from `:focus-visible` of the browser, in `press.css`. Where the
  line stands on a part inside the control, that rule has to go to the part too.
- `shrink` names the variable of `look.css` with the scale. `{@attach press.shrinks}` goes to what shrinks: all of
  a Button, only the thumb of a Switch. `press.scale` is its scale now. Where the control itself shrinks, write it
  into `--pm-press-scale`, which keeps the press area as it is.
- `--pm-press-area` is the smallest press area, from `--pm-button-press-area`. A control that is drawn smaller
  can be pressed beside it, and steps back from everything there that it does not stand on.
- `cutText(() => label)` in `cut-text.ts` ends a text of one line with an ellipsis: `{...cut.attributes}` on the
  element that holds nothing but the text. The box around it is a grid with the column `minmax(0, max-content)`,
  or a long text makes a grid of the application wider than its parent.
- `fieldScope()` in `field-scope.ts` is what a Field around the control sets, and is empty without one. `label`,
  `description` and `error` are ids of elements. `{...describedBy(field, rest)}` behind `{...rest}` announces
  them. Whoever holds a second control beside the one of the Field calls `setFieldScope` for it.
- `fade(…)` in `fade.ts` is the time and the curve of a CSS transition for a colour, d160 without an argument.
- A control keeps its size where a parent stretches what stands in it: `fit-content`, and not `align-self`, which
  would take the place in the row from the application.
- `test` from `web/gallery/tests/controls/controls.ts` opens a component, or a composition of that folder such as
  a form, also for a user with a touch screen. What every control owes is tried in `controls.spec.ts`, in three
  browsers.

## The shared parts of a control in Flutter

They stand in `flutter/pickman/lib/src/shared/`. Button and Switch show how they go together.

- `Pressable` in `press.dart` is every control that is pressed. Its `builder` gets the states hover,
  pressed and focus; `disabled` is added by the control, because a Field dims once for all that stands in
  it. What a screen reader gets is `semantics`, and nothing of what the builder draws. While a control is
  busy its `onPress` is null: it then keeps the focus, and takes no press.
- `keys` are Enter and Space, and Space alone for what is not pressed with Enter. A key that is held down
  presses once.
- A press gives the control the focus, without the focus line. The line shows only when the last thing the
  user touched was a key, so an application or a Label that moves the focus does nothing for it.
- `PressScale` stands inside the builder, around what shrinks: all of a Button, only the thumb of a Switch.
- `PressArea` in `theme/press_reach.dart` is the press area of a `Pressable`. `PmTheme` holds one
  `PressReach` around the application, which brings a press to the nearest control whose area holds it, so
  nobody who holds controls has to do anything. What lies above the control keeps the press, and so does a
  neighbour, unless its render object is in the list `_silent` there. So a render object of the kit that
  hears nothing goes into that list, or a Switch beside it has a press area of 28. Where something clips,
  the area ends.
- `Surface` draws a fill, a line inside the edge and the focus line outside it. `ContentColor` gives texts,
  icons and the ring of a Spinner their colour. Both fade by themselves, and jump when the theme changes.
- `CutText` is a text of one line. `look.labelText(…)?.style` from `text_style.dart` is a style of a contract
  as Flutter takes it.
- `FieldScope.of(context)` is what a Field around the control says, and is empty without one. A control
  announces its `hint`, `required` and `validation`. Whoever holds a second control beside the one of the
  Field, such as the Buttons of an Input Group, puts a scope of its own around that one.
- `test/shared/stage.dart` has the application, the pointers and the look at what is drawn for the tests of a
  control. What a case cannot say stands in `test/<component>/`.

## The shared parts of a control in egui

They stand in `rust/crates/egui/src/shared/`. Button and Switch show how they go together.

- `take_room(ui, size)` first, then `pressable(ui, id, rect, options)`, and only then the drawing: its
  answer holds the states hover, pressed and focus of this very frame, `fires` when it was pressed, and
  the `scale` of the press. `options.disabled` turns it off for everything; `busy` keeps the focus and takes
  no press. A component never asks `clicked()` or `hovered()` of egui.
- `options.least` is the press area of the contract. It reaches out of a smaller control and ends where
  another widget begins that is pressed or dragged. Two small controls meet half-way. So nobody who holds
  controls has to do anything for it, but only what is drawn in the same layer is seen.
- A press gives the control the focus, without the focus line. The line shows unless the pointer brought the
  focus, so a Label or a panel that moves it with `request_focus` does nothing for the line. A control that
  is not pressed, such as the panel of Tabs, asks `focused_by_key(ctx, id)`.
- The id is `self.id`, else `ui.next_auto_id()` before the room is taken. Hang every value that moves on
  it, as in `id.with("scale")`.
- `Surface` paints the fill, the line inside the edge and the focus line, and fades the first two.
  `fading` does so for any other colour. A `Movement` of the look gives its value with `toward` or, where it
  goes `from` and `to`, with `between`.
- `moved(ui, rect, way, scale, draw)` draws without taking room, and moves and scales all of it at once.
  Everything behind `pressable` is drawn in one.
- What stands on a `Surface` with an opacity takes its colour from `surface.over(ui, color)`. egui dims each
  shape alone, so the fill of a disabled Button would else shine through its label. An application's own
  icon is dimmed by egui, because nobody knows its colours. `over` takes the page to be `background`: on a
  ground far from it, such as a dark panel in light mode, the label of a disabled Button cannot be read.
  Before a component brings such a ground, `over` has to know its colour.
- `cut_text(ui, text, style, width)` is a text of one line, and takes all of `width` once it is cut. `paint`
  takes the response of the control.
- `FieldScope::of(ui)` is what a Field around the control says, and is empty without one. `announce` gives
  its texts and states to a screen reader. A component that dims itself leaves that out while the Field
  disables it. Whoever holds a second control beside the one of the Field, such as the Buttons of an Input
  Group, draws it in `FieldScope::default().show(ui, …)`, with only `disabled` taken over.
- `Stage` in `rust/crates/egui/tests/it/stage.rs` is a window with a mouse, a keyboard and a clock for the
  tests of a control. It gives the parts, the rectangles and the texts as they are seen, with their scale.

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

How an application writes the packages of a tag of this private repository:

```text
package.json   "@pickman/svelte": "git+ssh://git@github.com/alfin-efendy/pickman.git#svelte-v0.1.0"
pubspec.yaml   pickman: { git: { url: "https://github.com/alfin-efendy/pickman.git", ref: v0.1.0, path: flutter/pickman } }
Cargo.toml     pickman-egui = { git = "https://github.com/alfin-efendy/pickman.git", tag = "v0.1.0" }
```

- Bun needs the address with `git+ssh`. For one with `https` or `github:` it asks GitHub for an archive,
  without the sign-in of git, and a private repository answers 404. This one it gives to git, which tries
  https first and then ssh.
- git has to know the user without asking. `gh auth setup-git` sees to that. Without a sign-in the command
  ends with the reason and opens no window. An ssh that git is told to use, as in `core.sshCommand`, stays
  the one that is used. Cargo takes the sign-in of git with `CARGO_NET_GIT_FETCH_WITH_CLI=true`, which the
  command sets.
- A trial tag is made by `bun run release 0.0.1-try` on the `main` of a throwaway clone. When a tag is not on
  GitHub, `--from github` prints a line that pushes it alone and one that deletes it again. Run the first in
  that clone. Only the user runs either.

## GitHub

`check.yml` runs `bun run check` on Linux for each pull request and for `main`, `pictures-egui.yml` runs
`bun run check rust` on Windows for `main`, and `ios.yml` runs the cases of Flutter in an iPhone when somebody
starts it. A push to another branch starts nothing. `tools/repository/workflows.test.ts` reads the three files.

- No version stands in a workflow: a tool gets its own from `versions.json`, and an action stands there by its
  commit. Every job has a time limit, because all of them share a free allowance of $12 a month.
- When a picture is new or differs, the run fails and offers `new`, `accepted` and `difference` as a
  download, `pictures` or `pictures-egui`.
- The check has to pass on Linux without Node. `tools/patches/` holds one patch for that: TypeScript asks Bun
  for something that only Node has. `bun install` puts it in place. After a new version of TypeScript, make it
  again with `bun patch typescript`: `dependencies.test.ts` fails while the two versions differ. Without the
  patch, `22-web-types.test.ts` fails too, but only on Linux and only where there is no Node.
- Where there is a Node, Bun starts `tsc`, `svelte-check`, Prettier and Playwright with it. So `check.yml`
  takes the one of the runner away first.
- A workflow takes `GITHUB_ACTIONS` out of the environment of the check, because Bun then writes the names of
  the test files in another way than `23-web-tests.ts` reads them.
