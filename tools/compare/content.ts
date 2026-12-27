// Where in a picture something stands. Most examples are far smaller than their window, so the page of
// `bun run compare` shows that part alone.

import type { Picture } from "../pictures/png"

export type Box = { x: number; y: number; width: number; height: number }

/** The smallest box around all that has another colour than the corner, or nothing in an empty picture. */
export function contentOf({ width, height, data }: Picture): Box | undefined {
  // One number for each pixel instead of four, because a picture has millions of them.
  const pixels = new Uint32Array(data.buffer, data.byteOffset, width * height)
  const ground = pixels[0]
  let [left, top, right, bottom] = [width, height, -1, -1]
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[y * width + x] === ground) continue
      if (x < left) left = x
      if (x > right) right = x
      if (y < top) top = y
      bottom = y
    }
  }
  if (bottom === -1) return undefined
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}
