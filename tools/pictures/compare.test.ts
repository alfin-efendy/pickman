import { describe, expect, test } from "bun:test"

import { said } from "../check/sandbox"
import { differ as differFrom } from "./compare"
import { whatIsMissing } from "./linux"
import { decode, encode } from "./png"

/** A picture of one row, from its pixels. */
const row = (...pixels: number[][]) =>
  encode({ width: pixels.length, height: 1, data: Uint8Array.from(pixels.flat()) })

const differ = (old: Uint8Array, now: Uint8Array) => differFrom(old, decode(now))

const RED = [200, 0, 0, 255]
const BLUE = [0, 0, 200, 255]

describe("what differs between two pictures", () => {
  test("is nothing when every pixel is the same", () => {
    expect(differ(row(RED, BLUE), row(RED, BLUE))).toBeUndefined()
  })

  test("is one pixel when one channel of it is one step off, and that pixel is marked", () => {
    const found = differ(row(RED, BLUE), row(RED, [0, 0, 201, 255]))
    expect(found?.why).toBe("1 of 2 pixels")
    expect([...(found?.marked?.data.slice(4) ?? [])]).toEqual([255, 0, 255, 255])
    expect([...(found?.marked?.data.slice(0, 4) ?? [])]).not.toEqual([255, 0, 255, 255])
  })

  test("is found in the alpha of a pixel too", () => {
    expect(differ(row(RED), row([200, 0, 0, 254]))?.why).toBe("1 of 1 pixels")
  })

  test("is every pixel that only one of them has, and both sizes are named", () => {
    expect(differ(row(RED), row(RED, RED))?.why).toBe("1 of 2 pixels, and it is 2 by 1 instead of 1 by 1")
    expect(differ(row(RED, RED), row(RED))?.why).toBe("1 of 2 pixels, and it is 1 by 1 instead of 2 by 1")
  })

  test("is said of an accepted picture that cannot be read, so that --accept can mend it", () => {
    expect(differ(Buffer.from("a conflict"), row(RED))?.why).toContain("cannot be read")
  })
})

describe("the distribution among those of WSL", () => {
  test("is found, whatever stands beside it", () => {
    expect(whatIsMissing(said(0, "docker-desktop\r\nmy-ubuntu\r\n"))).toBeUndefined()
  })

  test("is missed when only another one stands there, or when WSL has none at all", () => {
    expect(whatIsMissing(said(0, "my-ubuntu-22\r\n"))).toContain("my-ubuntu")
    expect(whatIsMissing(said(1, "Windows Subsystem for Linux has no installed distributions."))).toContain(
      "tools/pictures/setup-linux.sh",
    )
  })
})
