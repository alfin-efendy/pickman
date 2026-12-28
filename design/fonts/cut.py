"""Cuts Inter and JetBrains Mono and writes them into the three packages.

    python design/fonts/cut.py [folder with the two archives]

README.md beside this file says how to run it in an environment of its own. What is cut comes from
originals.json; what came out is written to cut.json, which the tests in tools/fonts/ read.
"""

import hashlib
import io
import json
import sys
import unicodedata
import urllib.request
import zipfile
from importlib.metadata import version
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.unicodedata import script
from fontTools.varLib import instancer

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent

# Where each package keeps its fonts. Only the web reads WOFF2; Flutter and egui take TrueType.
PLACES = {
    "ttf": ["flutter/pickman/fonts", "rust/crates/tokens/fonts"],
    "woff2": ["web/svelte/src/tokens/fonts"],
}

# Every letter of these scripts, wherever Unicode has put it.
SCRIPTS = {"Latn", "Grek", "Cyrl"}

# And everything the original has in these blocks.
BLOCKS = [
    (0x0020, 0x007E),  # Basic Latin: digits, punctuation, "$"
    (0x00A0, 0x00FF),  # Latin-1 Supplement: "¢", "£", "¥", "·", "×"
    (0x02B0, 0x036F),  # modifier letters and the accents that combine with a letter
    (0x2000, 0x206F),  # General Punctuation
    (0x2116, 0x2116),  # the numero sign
    (0x2122, 0x2122),  # the trade mark
    (0x2190, 0x2199),  # the ten plain arrows
    (0x2212, 0x2212),  # the minus sign
]

# What the tool keeps by itself (kerning, marks, local forms, fractions, ligatures), and the figures
# of equal width, which it would drop.
FEATURES = [*subset.Options().layout_features, "tnum"]

# The names a reader of the font needs: family and version, and the copyright, trademark, maker and
# licence, which the Open Font License asks to travel with every copy.
NAMES = [*range(0, 10), 11, 12, 13, 14, 25]

# Inter draws large text in a second form when this axis is moved. Browsers move it by themselves,
# Flutter and egui do not, so it is fixed at the form of the text sizes, which is its default.
FIXED_AXES = {"opsz": 14}


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def checked(data, wanted, what):
    if sha256(data) != wanted:
        sys.exit(f"{what} has the SHA-256 {sha256(data)}, and originals.json says {wanted}")
    return data


def archive_of(original, folder):
    url = original["archive"]["url"]
    name = url.rsplit("/", 1)[1]
    if folder is not None:
        data = (folder / name).read_bytes()
    else:
        with urllib.request.urlopen(url) as answer:
            data = answer.read()
    return zipfile.ZipFile(io.BytesIO(checked(data, original["archive"]["sha256"], name)))


def wanted(character):
    return (
        script(chr(character)) in SCRIPTS
        # Every currency sign, also the ones that stand with their script, such as the baht.
        or unicodedata.category(chr(character)) == "Sc"
        or any(first <= character <= last for first, last in BLOCKS)
    )


def ranges(characters):
    """The characters as "0020-007E" and "00A0", the short way to write them down."""
    runs = []
    for character in sorted(characters):
        if runs and character == runs[-1][1] + 1:
            runs[-1][1] = character
        else:
            runs.append([character, character])
    return [f"{first:04X}" if first == last else f"{first:04X}-{last:04X}" for first, last in runs]


def cut(data):
    # The date in the font stays the one of the original, so that every run writes the same bytes.
    font = TTFont(io.BytesIO(data), recalcTimestamp=False)
    options = subset.Options()
    options.layout_features = FEATURES
    options.name_IDs = NAMES
    options.notdef_outline = True
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=[character for character in font.getBestCmap() if wanted(character)])
    subsetter.subset(font)
    axes = {axis.axisTag for axis in font["fvar"].axes}
    fixed = {tag: value for tag, value in FIXED_AXES.items() if tag in axes}
    if fixed:
        font = instancer.instantiateVariableFont(font, fixed)
    out = io.BytesIO()
    font.save(out)
    return out.getvalue()


def woff2(data):
    font = TTFont(io.BytesIO(data), recalcTimestamp=False)
    font.flavor = "woff2"
    out = io.BytesIO()
    font.save(out)
    return out.getvalue()


def main():
    for line in (HERE / "requirements.txt").read_text("utf-8").splitlines():
        if line and not line.startswith("#"):
            name, asked = line.split("==")
            if version(name) != asked:
                sys.exit(f"{name} is {version(name)}, and requirements.txt asks for {asked}")

    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    record = {}
    for family, original in json.loads((HERE / "originals.json").read_text("utf-8")).items():
        archive = archive_of(original, folder)
        data = checked(archive.read(original["font"]["path"]), original["font"]["sha256"], family)
        licence = original["licence"]
        licence_text = checked(archive.read(licence["path"]), licence["sha256"], licence["path"])
        (HERE / licence["file"]).write_bytes(licence_text)

        ttf = cut(data)
        files = {}
        for kind, content in {"ttf": ttf, "woff2": woff2(ttf)}.items():
            for place in PLACES[kind]:
                path = f"{place}/{family.replace(' ', '')}.{kind}"
                (ROOT / path).parent.mkdir(parents=True, exist_ok=True)
                (ROOT / path).write_bytes(content)
                (ROOT / place / licence["file"]).write_bytes(licence_text)
                files[path] = {"bytes": len(content), "sha256": sha256(content)}
                print(f"  {path}: {len(content)} bytes")
        record[family] = {
            "originalBytes": len(data),
            "originalCharacters": ranges(TTFont(io.BytesIO(data)).getBestCmap()),
            "files": files,
        }
    text = json.dumps(record, indent=2, ensure_ascii=False) + "\n"
    (HERE / "cut.json").write_bytes(text.encode("utf-8"))


if __name__ == "__main__":
    main()
