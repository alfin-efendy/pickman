// What the tests need to know of a font file: its characters, its axes, its names, and how wide a
// character is with an OpenType feature switched on. It reads TrueType and WOFF2 as their
// specifications describe them, and no more of either than the cut fonts use.

import { brotliDecompressSync } from "node:zlib"

export type Axis = { tag: string; min: number; default: number; max: number }

export type Font = {
  /** The glyph of every character the font has. */
  characters: Map<number, number>
  axes: Axis[]
  /** The names of the font by their number: 1 is the family, 13 the licence. */
  names: Map<number, string>
  /** The width of one character in the units of the font, with these features on. */
  width: (character: string, features?: string[]) => number
}

/** The tags a WOFF2 file writes as a number, in the order of its specification. */
const KNOWN_TAGS = (
  "cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern " +
  "LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar " +
  "bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat " +
  "Gloc Feat Sill"
)
  .split(" ")
  .map((tag) => tag.replace("_", " "))

const tagAt = (view: DataView, at: number) =>
  String.fromCharCode(view.getUint8(at), view.getUint8(at + 1), view.getUint8(at + 2), view.getUint8(at + 3))

const part = (view: DataView, from: number, length = view.byteLength - from) =>
  new DataView(view.buffer, view.byteOffset + from, length)

function tablesOfTrueType(file: DataView): Map<string, DataView> {
  const tables = new Map<string, DataView>()
  for (let index = 0; index < file.getUint16(4); index += 1) {
    const at = 12 + index * 16
    tables.set(tagAt(file, at), part(file, file.getUint32(at + 8), file.getUint32(at + 12)))
  }
  return tables
}

function tablesOfWoff2(file: DataView): Map<string, DataView> {
  let at = 48
  const number = () => {
    let value = 0
    for (;;) {
      const byte = file.getUint8(at++)
      value = value * 128 + (byte & 127)
      if (byte < 128) return value
    }
  }
  const listed: { tag: string; length: number; changed: boolean }[] = []
  for (let index = 0; index < file.getUint16(12); index += 1) {
    const flags = file.getUint8(at++)
    let tag = KNOWN_TAGS[flags & 63]
    if (tag === undefined) {
      tag = tagAt(file, at)
      at += 4
    }
    let length = number()
    // The outlines are rewritten unless they say 3; every other table is rewritten unless it says 0.
    const changed = tag === "glyf" || tag === "loca" ? flags >> 6 !== 3 : flags >> 6 !== 0
    if (changed) length = number()
    listed.push({ tag, length, changed })
  }
  const packed = new Uint8Array(file.buffer, file.byteOffset + at, file.getUint32(20))
  const content = new Uint8Array(brotliDecompressSync(packed))
  const tables = new Map<string, DataView>()
  let from = 0
  for (const { tag, length, changed } of listed) {
    if (!changed) tables.set(tag, new DataView(content.buffer, content.byteOffset + from, length))
    from += length
  }
  return tables
}

function readCharacters(cmap: DataView): Map<number, number> {
  const characters = new Map<number, number>()
  const add = (character: number, glyph: number) => {
    if (glyph !== 0) characters.set(character, glyph)
  }
  for (let index = 0; index < cmap.getUint16(2); index += 1) {
    const table = part(cmap, cmap.getUint32(4 + index * 8 + 4))
    const format = table.getUint16(0)
    if (format === 12) {
      for (let group = 0; group < table.getUint32(12); group += 1) {
        const at = 16 + group * 12
        const first = table.getUint32(at)
        for (let character = first; character <= table.getUint32(at + 4); character += 1)
          add(character, table.getUint32(at + 8) + character - first)
      }
    } else if (format === 4) {
      const segments = table.getUint16(6)
      for (let at = 14; at < 14 + segments; at += 2) {
        const last = table.getUint16(at)
        const first = table.getUint16(at + segments + 2)
        const delta = table.getUint16(at + 2 * segments + 2)
        const offsetAt = at + 3 * segments + 2
        const offset = table.getUint16(offsetAt)
        for (let character = first; character <= last && character !== 0xffff; character += 1) {
          const glyph =
            offset === 0 ? character : table.getUint16(offsetAt + offset + 2 * (character - first))
          add(character, offset !== 0 && glyph === 0 ? 0 : (glyph + delta) & 0xffff)
        }
      }
    }
  }
  return characters
}

function readAxes(fvar: DataView | undefined): Axis[] {
  if (fvar === undefined) return []
  const axes: Axis[] = []
  for (let index = 0; index < fvar.getUint16(8); index += 1) {
    const at = fvar.getUint16(4) + index * fvar.getUint16(10)
    const value = (step: number) => fvar.getInt32(at + step) / 65536
    axes.push({ tag: tagAt(fvar, at), min: value(4), default: value(8), max: value(12) })
  }
  return axes
}

function readNames(name: DataView): Map<number, string> {
  const names = new Map<number, string>()
  for (let index = 0; index < name.getUint16(2); index += 1) {
    const at = 6 + index * 12
    // The names for Windows, which are UTF-16.
    if (name.getUint16(at) !== 3) continue
    let text = ""
    const from = name.getUint16(4) + name.getUint16(at + 10)
    for (let step = 0; step < name.getUint16(at + 8); step += 2)
      text += String.fromCharCode(name.getUint16(from + step))
    names.set(name.getUint16(at + 6), text)
  }
  return names
}

function covered(coverage: DataView): number[] {
  const glyphs: number[] = []
  for (let index = 0; index < coverage.getUint16(2); index += 1) {
    if (coverage.getUint16(0) === 1) {
      glyphs.push(coverage.getUint16(4 + index * 2))
      continue
    }
    const at = 4 + index * 6
    for (let glyph = coverage.getUint16(at); glyph <= coverage.getUint16(at + 2); glyph += 1)
      glyphs.push(glyph)
  }
  return glyphs
}

/** The glyphs a feature puts in place of others, one for one. */
function readExchange(gsub: DataView | undefined, feature: string): Map<number, number> {
  const exchange = new Map<number, number>()
  if (gsub === undefined) return exchange
  const features = part(gsub, gsub.getUint16(6))
  const lookups = part(gsub, gsub.getUint16(8))
  const wanted = new Set<number>()
  for (let index = 0; index < features.getUint16(0); index += 1) {
    if (tagAt(features, 2 + index * 6) !== feature) continue
    const table = part(features, features.getUint16(2 + index * 6 + 4))
    for (let entry = 0; entry < table.getUint16(2); entry += 1) wanted.add(table.getUint16(4 + entry * 2))
  }
  for (const index of wanted) {
    const lookup = part(lookups, lookups.getUint16(2 + index * 2))
    for (let entry = 0; entry < lookup.getUint16(4); entry += 1) {
      let table = part(lookup, lookup.getUint16(6 + entry * 2))
      let type = lookup.getUint16(0)
      if (type === 7) {
        type = table.getUint16(2)
        table = part(table, table.getUint32(4))
      }
      if (type !== 1) continue
      const shifted = table.getUint16(0) === 1
      covered(part(table, table.getUint16(2))).forEach((glyph, place) => {
        const other = shifted ? (glyph + table.getUint16(4)) & 0xffff : table.getUint16(6 + place * 2)
        if (!exchange.has(glyph)) exchange.set(glyph, other)
      })
    }
  }
  return exchange
}

export function readFont(bytes: Uint8Array): Font {
  const file = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const tables = tagAt(file, 0) === "wOF2" ? tablesOfWoff2(file) : tablesOfTrueType(file)
  const table = (tag: string) => {
    const found = tables.get(tag)
    if (found === undefined) throw new Error(`the font has no table ${tag}`)
    return found
  }
  const characters = readCharacters(table("cmap"))
  const measured = table("hhea").getUint16(34)
  return {
    characters,
    axes: readAxes(tables.get("fvar")),
    names: readNames(table("name")),
    width: (character, features = []) => {
      let glyph = characters.get(character.codePointAt(0) as number)
      if (glyph === undefined) throw new Error(`the font has no "${character}"`)
      for (const feature of features) glyph = readExchange(tables.get("GSUB"), feature).get(glyph) ?? glyph
      return table("hmtx").getUint16(Math.min(glyph, measured - 1) * 4)
    },
  }
}
