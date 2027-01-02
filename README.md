# pickman

pickman is a UI kit for an application that runs on more than one platform. It draws the same components
in Svelte on the web, in Flutter on phones and in egui on the desktop, with one look, one set of names and
one motion.

<p>
  <img src="web/gallery/pictures/card/with-footer.light.png" width="74%" alt="On the web, in light mode: a Card called Notifications. It holds two settings, each with a line of explanation and a Switch, the first on and the second off. Below them stands a black Button, Save changes.">
  <img src="flutter/gallery/pictures/card/with-footer.dark.png" width="24%" alt="On a phone, in dark mode: the same Card with the same texts, Switches and Button. The Button is white.">
</p>

It is made for somebody who builds the same application for two or three of these platforms and wants it to
look and behave alike on each.

- The components are modelled on those of [shadcn/ui](https://ui.shadcn.com), and the look and the motion
  follow [beUI](https://beui.dev). The code is written here. It uses no Tailwind, and nothing of Material.
- A package needs Svelte, the Flutter SDK or egui, and brings nothing else along.
- There is a light and a dark mode. The application gives one colour as its accent, and the kit works out
  the text on it, its hover and pressed fills and its lines.
- On the web and in Flutter, the kit moves less when the user has asked the system for that. In egui the
  application says so, because egui does not know the setting.

## What exists today

**There is no release yet.** No version has a tag, and the packages are not on npm, pub.dev or crates.io.
Until the first version, names and values can still change.

The kit has 26 components, each with [a page of its own](docs/components/). You can use them on all three
platforms, except for these, which are designed and not built yet:

- [Alert Dialog](docs/components/alert-dialog.md)
- [Combobox](docs/components/combobox.md)
- [Dialog](docs/components/dialog.md)
- [Dropdown Menu](docs/components/dropdown-menu.md)
- [Select](docs/components/select.md)
- [Toast](docs/components/toast.md)
- [Tooltip](docs/components/tooltip.md)

## See the components

The galleries show each component that is built, in its states. They need [Bun](https://bun.sh) 1.5.0 or later:

```sh
git clone https://github.com/alfin-efendy/pickman.git
cd pickman
bun install
bun run gallery web
```

The last command opens the gallery of the web in your browser. There are two more:

- `bun run gallery egui` opens a window on your desktop. It needs Rust 1.95 or later. The first start takes
  longer, because Cargo builds it.
- `bun run gallery flutter` needs Flutter 3.50 or later. It opens a window on Windows, and with
  `--device phone` it opens on the Android phone that is connected.

## Use it in an application

Until there is a version, an application takes a package from a checkout. Clone pickman beside your
application, as above, and name the package by its path:

| Platform | Needs | In the file | Write |
|---|---|---|---|
| Web | Svelte 5.55.7 or later, and a bundler that reads TypeScript, such as Vite | `package.json`, in `dependencies` | `"@pickman/svelte": "file:../pickman/web/svelte"` |
| Phones | Flutter 3.50 or later | `pubspec.yaml`, in `dependencies` | `pickman: { path: ../pickman/flutter/pickman }` |
| Desktop | Rust 1.95 or later, and egui 0.38 | `Cargo.toml`, in `[dependencies]` | `pickman-egui = { path = "../pickman/rust/crates/egui" }` |

An application needs two more things:

- The theme of the kit stands once around the components. Their pages show it in each language, with the
  import and an example: [Button](docs/components/button.md) is a good first one.
- On the web, write `import "@pickman/svelte/fonts.css"` once, which brings the two fonts. Without it, a text
  takes a font of the system. The packages for Flutter and egui have the fonts in them.

## Where to read on

- [docs/components/](docs/components/) has one page for each component: its parts, options, states and
  accessibility.
- [DESIGN.md](DESIGN.md) describes the look: colours, type, spacing and motion.
- [CONTRIBUTING.md](CONTRIBUTING.md) says how to report a fault, wish for something or send a change.
- [AGENTS.md](AGENTS.md) holds the rules of the code and every command, for people and for coding agents.
- [SECURITY.md](SECURITY.md) says how to report a vulnerability.

## Licence

pickman is under the [MIT licence](LICENSE). The two fonts that come with it, Inter and JetBrains Mono, are
under the SIL Open Font License. [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) names the other projects
whose files or values stand here.
