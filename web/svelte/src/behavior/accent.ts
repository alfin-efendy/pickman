// The accent rule: one colour becomes a family of eight.
// It is written once, here, and read by the generator and by the Svelte package.
// The rule itself stands in docs/specs/2026-12-26-ui-kit-foundation/contracts/accent-rule.md,
// its cases in design/vectors/accent.json. Colours are sRGB with 8 bits per channel.

export type Rgb = { r: number; g: number; b: number; a: number }
export type Mode = "light" | "dark"
export type Surfaces = { page: Rgb; card: Rgb }
export type AccentFamily = {
  fill: Rgb
  on: Rgb
  hover: Rgb
  pressed: Rgb
  tint: Rgb
  tintHover: Rgb
  text: Rgb
  outline: Rgb
}

const BLACK: Rgb = { r: 0, g: 0, b: 0, a: 255 }
const WHITE: Rgb = { r: 255, g: 255, b: 255, a: 255 }

/** An alpha of the rule, such as 0.10, as the 8 bits a file holds. */
export function alphaToByte(alpha: number): number {
  return byte(alpha * 255)
}

function byte(value: number): number {
  return Math.min(255, Math.max(0, Math.round(value)))
}

/** `#rgb`, `#rrggbb` or `#rrggbbaa`. */
export function parseColor(value: string): Rgb {
  const digits = value.startsWith("#") ? value.slice(1) : value
  const wide = digits.length <= 4 ? digits.replace(/./g, (d) => d + d) : digits
  if (!/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(wide)) throw new Error(`not a colour: ${value}`)
  return {
    r: parseInt(wide.slice(0, 2), 16),
    g: parseInt(wide.slice(2, 4), 16),
    b: parseInt(wide.slice(4, 6), 16),
    a: wide.length === 8 ? parseInt(wide.slice(6, 8), 16) : 255,
  }
}

/** `#rrggbb`, or `#rrggbbaa` when the colour is not opaque. */
export function formatColor(color: Rgb): string {
  const pair = (value: number) => byte(value).toString(16).padStart(2, "0")
  const opaque = `#${pair(color.r)}${pair(color.g)}${pair(color.b)}`
  return color.a >= 255 ? opaque : `${opaque}${pair(color.a)}`
}

function linear(channel: number): number {
  const v = channel / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

function gamma(value: number): number {
  return value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055
}

function luminance(color: Rgb): number {
  return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b)
}

/** The contrast ratio of WCAG 2.2, from 1 to 21. Alpha is ignored: lay a colour over its surface first. */
export function contrast(a: Rgb, b: Rgb): number {
  const [high, low] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number]
  return (high + 0.05) / (low + 0.05)
}

/** `a × (1 − share) + b × share` per channel, on the sRGB values as they are written, rounded to 8 bits. */
export function mix(a: Rgb, b: Rgb, share: number): Rgb {
  return {
    r: byte(a.r * (1 - share) + b.r * share),
    g: byte(a.g * (1 - share) + b.g * share),
    b: byte(a.b * (1 - share) + b.b * share),
    a: 255,
  }
}

/** A colour with alpha drawn over an opaque surface, rounded to 8 bits. */
export function over(top: Rgb, surface: Rgb): Rgb {
  return mix(surface, top, top.a / 255)
}

/** Lightness, chroma and hue, with the constants of https://bottosson.github.io/posts/oklab/. */
type Oklch = { l: number; c: number; h: number }

function toOklch(color: Rgb): Oklch {
  const r = linear(color.r)
  const g = linear(color.g)
  const b = linear(color.b)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const okL = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const okA = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const okB = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { l: okL, c: Math.hypot(okA, okB), h: Math.atan2(okB, okA) }
}

function toLinearRgb({ l, c, h }: Oklch): [number, number, number] {
  const a = c * Math.cos(h)
  const b = c * Math.sin(h)
  const lc = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const mc = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const sc = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * lc - 3.3077115913 * mc + 0.2309699292 * sc,
    -1.2684380046 * lc + 2.6097574011 * mc - 0.3413193965 * sc,
    -0.0041960863 * lc - 0.7034186147 * mc + 1.707614701 * sc,
  ]
}

function insideSrgb(channels: [number, number, number]): boolean {
  return channels.every((v) => v >= -1e-4 && v <= 1 + 1e-4)
}

/**
 * OKLCH to sRGB, rounded to 8 bits. Lightness and hue are kept; chroma is lowered by halving
 * 30 times until the colour exists in sRGB, and what is left is clipped.
 */
function fromOklch({ l, c, h }: Oklch): Rgb {
  let low = 0
  let high = c
  if (insideSrgb(toLinearRgb({ l, c, h }))) low = c
  else {
    for (let step = 0; step < 30; step++) {
      const middle = (low + high) / 2
      if (insideSrgb(toLinearRgb({ l, c: middle, h }))) low = middle
      else high = middle
    }
  }
  const [r, g, b] = toLinearRgb({ l, c: low, h })
  return {
    r: byte(gamma(Math.min(1, Math.max(0, r))) * 255),
    g: byte(gamma(Math.min(1, Math.max(0, g))) * 255),
    b: byte(gamma(Math.min(1, Math.max(0, b))) * 255),
    a: 255,
  }
}

function lowestContrast(color: Rgb, surfaces: Rgb[]): number {
  return Math.min(...surfaces.map((surface) => contrast(color, surface)))
}

/**
 * `fill` with its lightness moved until it reaches `minimum` on every surface: down in light,
 * up in dark. Hue and chroma stay. The smallest move is found by halving the interval 40 times.
 */
function moveLightness(fill: Rgb, surfaces: Rgb[], minimum: number, mode: Mode): Rgb {
  if (lowestContrast(fill, surfaces) >= minimum) return fill
  const { l, c, h } = toOklch(fill)
  const direction = mode === "light" ? -1 : 1
  let low = 0
  let high = direction < 0 ? l : 1 - l
  for (let step = 0; step < 40; step++) {
    const middle = (low + high) / 2
    if (lowestContrast(fromOklch({ l: l + direction * middle, c, h }), surfaces) >= minimum) high = middle
    else low = middle
  }
  return fromOklch({ l: l + direction * high, c, h })
}

/** The eight roles of one colour, in one mode. `surfaces` holds `page` and `card` of that mode. */
export function accentFamily(fill: Rgb, surfaces: Surfaces, mode: Mode): AccentFamily {
  const opaqueFill: Rgb = { ...fill, a: 255 }
  const on = contrast(opaqueFill, BLACK) >= contrast(opaqueFill, WHITE) ? BLACK : WHITE

  const towardsPage = contrast(on, mix(opaqueFill, surfaces.page, 0.2)) >= 4.5
  const target = towardsPage ? surfaces.page : on === BLACK ? WHITE : BLACK

  const tint: Rgb = { ...opaqueFill, a: alphaToByte(0.1) }
  const tintHover: Rgb = { ...opaqueFill, a: alphaToByte(0.16) }
  const under = [surfaces.page, surfaces.card]
  const surfacesBelow = [
    ...under,
    ...under.flatMap((surface) => [over(tint, surface), over(tintHover, surface)]),
  ]

  return {
    fill: opaqueFill,
    on,
    hover: mix(opaqueFill, target, 0.1),
    pressed: mix(opaqueFill, target, 0.2),
    tint,
    tintHover,
    text: moveLightness(opaqueFill, surfacesBelow, 4.5, mode),
    outline: moveLightness(opaqueFill, surfacesBelow, 3, mode),
  }
}
