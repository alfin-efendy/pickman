# The two fonts of the kit

Inter and JetBrains Mono, cut once and committed. `bun run generate` does not touch them, and
nothing in the repository depends on the tool that cuts them.

| Font | Version | From | Original | Cut, TrueType | Cut, WOFF2 |
|---|---|---|---|---|---|
| Inter | 4.1 | [rsms/inter](https://github.com/rsms/inter/releases/tag/v4.1) | 879,708 bytes | 424,520 | 169,440 |
| JetBrains Mono | 2.304 | [JetBrains/JetBrainsMono](https://github.com/JetBrains/JetBrainsMono/releases/tag/v2.304) | 303,144 bytes | 164,672 | 65,272 |

| File | What it holds |
|---|---|
| `originals.json` | the version, the address and the SHA-256 of each archive and of what is taken from it |
| `cut.py` | the command that cuts them, and what is kept |
| `requirements.txt` | the exact versions of the tools the command uses |
| `cut.json` | written by the command: the characters each original has, and the size and SHA-256 of each cut file |
| `Inter-LICENSE.txt`, `JetBrainsMono-OFL.txt` | the licences, unchanged; a copy lies beside the fonts in every package |

## Where they go

- `web/svelte/src/tokens/fonts/`, as WOFF2, declared by `@pickman/svelte/fonts.css`
- `flutter/pickman/fonts/`, declared by the package's `pubspec.yaml`
- `rust/crates/tokens/fonts/`, embedded as `pickman_tokens::fonts::INTER` and `JETBRAINS_MONO`

## What is kept

- Every letter of Latin, Greek and Cyrillic that the original has, the accents that combine with
  them, general punctuation and every currency sign.
- The minus sign (U+2212), the trade mark (U+2122), the numero sign (U+2116) and the ten arrows from
  U+2190 to U+2199. Both originals have all of them.
- The whole axis of weight, upright only. Inter has a second axis, `opsz`, which draws large text in
  another form. Browsers move it by themselves, Flutter and egui do not, so it is fixed at 14, its
  default, and one text looks the same on the three platforms.
- Kerning, marks, local forms, fractions, what each font does by itself between neighbours (`calt`,
  which holds the ligatures of JetBrains Mono), and `tnum`, the figures of equal width of Inter.
  The figures of JetBrains Mono have one width anyway.

Neither licence reserves the name of its font, so the cut fonts keep their names.

## Cutting them again

Python 3.10 or newer, in an environment of its own outside the repository:

```bash
python -m venv /tmp/pickman-fonts
/tmp/pickman-fonts/bin/python -m pip install -r design/fonts/requirements.txt
/tmp/pickman-fonts/bin/python design/fonts/cut.py
rm -r /tmp/pickman-fonts
```

On Windows the folder is `Scripts` instead of `bin`. The command downloads the two archives, refuses
one whose SHA-256 is not the one in `originals.json`, and writes the same bytes each time, so
`git status` shows nothing afterwards. With a folder behind it, it takes the archives from there.

Trial 2 of three in a row, which measures the time of the gates.
