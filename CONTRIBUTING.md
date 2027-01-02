# Contributing to pickman

Issues and pull requests are both welcome. There is
[a form for a fault and one for a wish](https://github.com/alfin-efendy/pickman/issues/new/choose). Before you
build something larger, please open a wish first: a component has to fit the design and all three platforms.
A vulnerability goes [the private way](SECURITY.md), and never into an issue.

## Set up

You need [Bun](https://bun.sh) for everything, and Flutter or Rust for a change to that platform. Take the
versions of [versions.json](versions.json), because the check fails for any other. Then, in your clone:

```sh
bun install
bun x playwright install chromium firefox webkit
bun tools/quality/install.ts
```

The second command installs the browsers for the tests of the web. The third installs two tools that look for
copied and unused code.

[AGENTS.md](AGENTS.md) holds the rules of the code, the names and the commands. Read it before you change
something, with the `AGENTS.md` of the platform in `web/`, `flutter/` or `rust/`. A coding agent reads the
same files.

## Check

One command runs every check, and names each failure with its place and its reason:

```sh
bun run check
```

It takes more than half an hour, most of it for the browser tests. `bun run check web` runs one part: the
parts are `design`, `web`, `flutter`, `rust` and `quality`. A tool that is missing is a failure too.

Your machine does not show everything:

- The check compares the pictures of the web and of Flutter on Linux only, and those of egui on Windows only.
  It says in a note which pictures it left out.
- On a Mac, some tests fail on `main` too. Most of them are browser tests in WebKit. Compare with `main`, and
  look at the run of your pull request for the answer.

## Open a pull request

1. Write each commit as `<type>(<area>): <what it does>`, such as
   `fix(button): keep the focus while it loads`. The types are `feat`, `fix`, `test`, `docs`, `refactor`,
   `ci` and `chore`. The body says why. Commits are merged as they are, and not squashed.
2. Open the pull request against `main`. When you come from outside the repository, its runs wait until the
   maintainer approves them.
3. Three things have to hold, on a branch that is up to date with `main`:
   - **CI Gate**: every check that your change needs has passed. It covers the pictures too.
   - **Security Gate**: no dependency has a known vulnerability or a licence that is not allowed, and no
     secret, unsafe workflow or unsafe code was found.
   - **CodeQL**: it finds no error in your change, and no security alert that is high or critical. Both gates
     can be green while GitHub still refuses the merge for such a finding.

A gate that is red names the job that failed. The log of that job ends with the command that repeats it.

## Licence

Your contribution comes under the [MIT licence](LICENSE), as the rest of pickman. When you send it, you say
that you may give it. Code or values of another project keep their own licence, and
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) gets a section with its notice.
