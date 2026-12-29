import { describe, expect, test } from "bun:test"

import { decode, encode } from "./png"

/**
 * Pictures of 3 by 5 pixels that another program wrote: one for each colour type, with the five
 * filters of PNG in its five rows and its data in two chunks.
 */
const WRITTEN_ELSEWHERE = {
  "red, green, blue and alpha":
    "iVBORw0KGgoAAAANSUhEUgAAAAMAAAAFCAYAAACAcVaiAAAAHklEQVR4nGPg+sXwP+Bn1OtpP7ZcZ+S9ZP7N7X/UGxBmYr7OJuwBAAAAHklEQVRh/h2OuXXz8lTfeH5SfXPyEwtY5D8IR30HAFPiIaq7lAJSAAAAAElFTkSuQmCC",
  "red, green and blue":
    "iVBORw0KGgoAAAANSUhEUgAAAAMAAAAFCAIAAAAPE8H1AAAAGklEQVR4nGPg+sUQ8DNq2o8tjLyXzN3+R7n9j2JivisYCDUAAAAaSURBVGEORdy6eapvPFXfnGQB8f6bM/+PAgAFExP/FSSNEAAAAABJRU5ErkJggg==",
  gray: "iVBORw0KGgoAAAANSUhEUgAAAAMAAAAFCAAAAAClGgl+AAAADklEQVR4nGPgCpjGyOvmxsTMzG5uJskAAAAOSURBVMzMrarKwszMDAAbLQH7OeIdIAAAAABJRU5ErkJggg==",
  "gray and alpha":
    "iVBORw0KGgoAAAANSUhEUgAAAAMAAAAFCAQAAAAqeJ4pAAAAEklEQVR4nGPg+h/wetp1Rt5vbm/c3jCgJOjXAAAAEklEQVQxfwdD7jzVT6qfWCA8ABmBD6bpVSIXAAAAAElFTkSuQmCC",
}

/** The colours those pictures were written with. */
const colorAt = (x: number, y: number) => ({
  red: 10 + 70 * x + 3 * y,
  green: 250 - 40 * y - x,
  blue: (x * 90 + y * 55) % 256,
  alpha: 255 - 20 * x - 9 * y,
})

const pixels = (of: (color: ReturnType<typeof colorAt>) => number[]) =>
  [0, 1, 2, 3, 4].flatMap((y) => [0, 1, 2].flatMap((x) => of(colorAt(x, y))))

const read = (name: keyof typeof WRITTEN_ELSEWHERE) => decode(Buffer.from(WRITTEN_ELSEWHERE[name], "base64"))

function isRead(file: Uint8Array): boolean {
  try {
    decode(file)
    return true
  } catch {
    return false
  }
}

describe("reading a PNG that another program wrote", () => {
  test("gives each pixel of red, green, blue and alpha", () => {
    const picture = read("red, green, blue and alpha")
    expect({ width: picture.width, height: picture.height }).toEqual({ width: 3, height: 5 })
    expect([...picture.data]).toEqual(pixels(({ red, green, blue, alpha }) => [red, green, blue, alpha]))
  })

  test("is opaque where the file has no alpha", () => {
    expect([...read("red, green and blue").data]).toEqual(
      pixels(({ red, green, blue }) => [red, green, blue, 255]),
    )
  })

  test("spreads grey over the three colours", () => {
    expect([...read("gray").data]).toEqual(pixels(({ red }) => [red, red, red, 255]))
    expect([...read("gray and alpha").data]).toEqual(pixels(({ red, alpha }) => [red, red, red, alpha]))
  })

  test("refuses what it cannot read, rather than comparing something else", () => {
    const palette =
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACAQMAAABIeJ9nAAAAA1BMVEUAAACnej3aAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC"
    expect(() => decode(Buffer.from(palette, "base64"))).toThrow("without a palette")
    expect(() => decode(Buffer.from("no picture at all"))).toThrow("no PNG")
    expect(() => decode(Buffer.from(WRITTEN_ELSEWHERE.gray, "base64").subarray(0, 60))).toThrow()
  })

  test("refuses a file whose bytes were damaged, wherever they lie", () => {
    const whole = Buffer.from(WRITTEN_ELSEWHERE.gray, "base64")
    // Every byte before the last chunk, whose twelve bytes only say that the file ends.
    const readAll = [...whole.keys()].slice(0, -12).filter((at) => {
      const damaged = Buffer.from(whole)
      damaged[at] = (damaged[at] as number) ^ 1
      return isRead(damaged)
    })
    expect(readAll).toEqual([])
    expect(isRead(encode({ width: 0, height: 0, data: new Uint8Array(0) }))).toBe(false)
  })
})

test("a picture that is written is read again as it was", () => {
  const picture = read("red, green, blue and alpha")
  expect(decode(encode(picture))).toEqual(picture)
})
