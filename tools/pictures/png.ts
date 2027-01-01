// Reads and writes PNG, as far as `bun run pictures` needs it, with nothing but zlib. Playwright,
// Flutter and egui all write 8 bits per channel without interlacing; anything else is refused.

import { crc32, deflateSync, inflateSync } from "node:zlib"

/** A picture as rows of pixels, four bytes each: red, green, blue and alpha. */
export type Picture = { width: number; height: number; data: Uint8Array }

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

/** How many channels a pixel has, by the colour type of PNG: grey, colour, grey and alpha, all four. */
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 4: 2, 6: 4 }

/** What the chunks of a file hold: the size of the picture, its channels and its packed rows. */
function readChunks(file: Uint8Array) {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength)
  let width = 0
  let height = 0
  let channels = 0
  const packed: Uint8Array[] = []
  for (let at = 8; at + 12 <= file.length;) {
    const length = view.getUint32(at)
    const type = String.fromCharCode(...file.subarray(at + 4, at + 8))
    const start = at + 8
    if (start + length + 4 > file.length) break
    if (view.getUint32(start + length) !== crc32(file.subarray(at + 4, start + length))) {
      throw new Error("this PNG is damaged")
    }
    if (type === "IHDR") {
      width = view.getUint32(start)
      height = view.getUint32(start + 4)
      const [depth, color, , , interlaced] = file.subarray(start + 8, start + 13)
      channels = CHANNELS[color as number] ?? 0
      if (depth !== 8 || channels === 0 || interlaced !== 0) {
        throw new Error("only a PNG of 8 bits a channel is read, without a palette and not interlaced")
      }
    }
    if (type === "IDAT") packed.push(file.subarray(start, start + length))
    if (type === "IEND") break
    at = start + length + 4
  }

  return { width, height, channels, packed }
}

/** The bytes of the pixels, without the filter that opens each row. */
function unfiltered(rows: Uint8Array, height: number, row: number, channels: number): Uint8Array {
  const plain = new Uint8Array(row * height)
  for (let y = 0; y < height; y++) {
    const filter = rows[y * (row + 1)]
    for (let x = 0; x < row; x++) {
      const to = y * row + x
      const left = x >= channels ? (plain[to - channels] as number) : 0
      const up = y > 0 ? (plain[to - row] as number) : 0
      const corner = x >= channels && y > 0 ? (plain[to - row - channels] as number) : 0
      plain[to] = (rows[y * (row + 1) + 1 + x] as number) + predicted(filter, left, up, corner)
    }
  }
  return plain
}

export function decode(file: Uint8Array): Picture {
  if (SIGNATURE.some((byte, at) => file[at] !== byte)) throw new Error("this is no PNG")
  const { width, height, channels, packed } = readChunks(file)

  if (width * height * channels === 0 || packed.length === 0) throw new Error("this PNG holds no picture")
  const rows = inflateSync(Buffer.concat(packed))
  const row = width * channels
  if (rows.length !== (row + 1) * height) throw new Error("this PNG is cut short")
  const plain = unfiltered(rows, height, row, channels)

  const data = new Uint8Array(width * height * 4)
  for (let pixel = 0; pixel < width * height; pixel++) {
    const from = pixel * channels
    const gray = channels < 3
    const red = plain[from] as number
    data[pixel * 4] = red
    data[pixel * 4 + 1] = gray ? red : (plain[from + 1] as number)
    data[pixel * 4 + 2] = gray ? red : (plain[from + 2] as number)
    data[pixel * 4 + 3] = channels % 2 === 0 ? (plain[from + channels - 1] as number) : 255
  }
  return { width, height, data }
}

/** What the filter of a row foretells for a byte, from the bytes to its left and above. */
function predicted(filter: number | undefined, left: number, up: number, corner: number): number {
  if (filter === 0) return 0
  if (filter === 1) return left
  if (filter === 2) return up
  if (filter === 3) return (left + up) >> 1
  if (filter !== 4) throw new Error(`PNG knows no filter ${filter}`)
  const guess = left + up - corner
  const [byLeft, byUp, byCorner] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)]
  if (byLeft <= byUp && byLeft <= byCorner) return left
  return byUp <= byCorner ? up : corner
}

export function encode({ width, height, data }: Picture): Uint8Array {
  const chunk = (type: string, content: Uint8Array) => {
    const whole = Buffer.alloc(content.length + 12)
    whole.writeUInt32BE(content.length, 0)
    whole.write(type, 4, "latin1")
    whole.set(content, 8)
    whole.writeUInt32BE(crc32(whole.subarray(4, content.length + 8)), content.length + 8)
    return whole
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 6, 0, 0, 0], 8)
  // Every row opens with the number of its filter, and 0 is none.
  const rows = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    rows.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1)
  }
  return Buffer.concat([
    Uint8Array.from(SIGNATURE),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", new Uint8Array(0)),
  ])
}
