//! The accent rule: one colour becomes a family of eight. The rule stands in
//! `docs/specs/2026-12-26-ui-kit-foundation/contracts/accent-rule.md`, its cases in
//! `design/vectors/accent.json`. `web/svelte/src/behavior/accent.ts` is the same rule for the
//! generator and the web.

use pickman_tokens::Color;

/// Whether the family is for a light page or for a dark one.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Hash)]
pub enum Mode {
    Light,
    Dark,
}

/// The two colours that a part can stand on: `background` and `card` of one mode.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct Surfaces {
    pub page: Color,
    pub card: Color,
}

/// The eight roles of one colour in one mode. `tint` and `tint_hover` carry an alpha.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct AccentFamily {
    pub fill: Color,
    pub on: Color,
    pub hover: Color,
    pub pressed: Color,
    pub tint: Color,
    pub tint_hover: Color,
    pub text: Color,
    pub outline: Color,
}

/// The eight roles of one colour, in one mode. The alpha of `fill` is ignored.
#[must_use]
pub fn accent_family(fill: Color, surfaces: Surfaces, mode: Mode) -> AccentFamily {
    let Surfaces { page, card } = surfaces;
    let fill = Color::new(fill.r, fill.g, fill.b, u8::MAX);
    let on = if contrast(fill, BLACK) >= contrast(fill, WHITE) {
        BLACK
    } else {
        WHITE
    };

    let target = if contrast(on, mix(fill, page, 0.2)) >= 4.5 {
        page
    } else if on == BLACK {
        WHITE
    } else {
        BLACK
    };

    let tint = Color {
        a: byte(0.1 * 255.0),
        ..fill
    };
    let tint_hover = Color {
        a: byte(0.16 * 255.0),
        ..fill
    };
    let below = [
        page,
        card,
        over(tint, page),
        over(tint_hover, page),
        over(tint, card),
        over(tint_hover, card),
    ];

    AccentFamily {
        fill,
        on,
        hover: mix(fill, target, 0.1),
        pressed: mix(fill, target, 0.2),
        tint,
        tint_hover,
        text: move_lightness(fill, &below, 4.5, mode),
        outline: move_lightness(fill, &below, 3.0, mode),
    }
}

const BLACK: Color = Color::new(0, 0, 0, u8::MAX);
const WHITE: Color = Color::new(u8::MAX, u8::MAX, u8::MAX, u8::MAX);

/// Rounded to 8 bits, and kept between 0 and 255.
fn byte(value: f64) -> u8 {
    value.round() as u8
}

/// A channel in linear light.
fn linear(channel: u8) -> f64 {
    let v = f64::from(channel) / 255.0;
    if v <= 0.04045 {
        v / 12.92
    } else {
        ((v + 0.055) / 1.055).powf(2.4)
    }
}

/// A channel in linear light, as sRGB writes it.
fn gamma(value: f64) -> f64 {
    if value <= 0.003_130_8 {
        value * 12.92
    } else {
        1.055 * value.powf(1.0 / 2.4) - 0.055
    }
}

fn luminance(color: Color) -> f64 {
    0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b)
}

/// The contrast ratio of WCAG 2.2, from 1 to 21. Alpha is ignored: lay a colour over its surface first.
fn contrast(a: Color, b: Color) -> f64 {
    let (a, b) = (luminance(a), luminance(b));
    (a.max(b) + 0.05) / (a.min(b) + 0.05)
}

/// `a × (1 − share) + b × share` per channel, on the sRGB values as they are written, rounded to 8 bits.
fn mix(a: Color, b: Color, share: f64) -> Color {
    let channel = |a: u8, b: u8| byte(f64::from(a) * (1.0 - share) + f64::from(b) * share);
    Color::new(channel(a.r, b.r), channel(a.g, b.g), channel(a.b, b.b), u8::MAX)
}

/// A colour with alpha drawn over an opaque surface, rounded to 8 bits.
fn over(top: Color, surface: Color) -> Color {
    mix(surface, top, f64::from(top.a) / 255.0)
}

/// Lightness, chroma and hue, with the constants of <https://bottosson.github.io/posts/oklab/>.
#[derive(Clone, Copy)]
struct Oklch {
    l: f64,
    c: f64,
    h: f64,
}

impl Oklch {
    fn from_color(color: Color) -> Self {
        let (r, g, b) = (linear(color.r), linear(color.g), linear(color.b));
        let l = (0.412_221_470_8 * r + 0.536_332_536_3 * g + 0.051_445_992_9 * b).cbrt();
        let m = (0.211_903_498_2 * r + 0.680_699_545_1 * g + 0.107_396_956_6 * b).cbrt();
        let s = (0.088_302_461_9 * r + 0.281_718_837_6 * g + 0.629_978_700_5 * b).cbrt();
        let lightness = 0.210_454_255_3 * l + 0.793_617_785 * m - 0.004_072_046_8 * s;
        let a = 1.977_998_495_1 * l - 2.428_592_205 * m + 0.450_593_709_9 * s;
        let b = 0.025_904_037_1 * l + 0.782_771_766_2 * m - 0.808_675_766 * s;
        Self {
            l: lightness,
            c: a.hypot(b),
            h: b.atan2(a),
        }
    }

    fn to_linear(self) -> [f64; 3] {
        let (a, b) = (self.c * self.h.cos(), self.c * self.h.sin());
        let l = (self.l + 0.396_337_777_4 * a + 0.215_803_757_3 * b).powi(3);
        let m = (self.l - 0.105_561_345_8 * a - 0.063_854_172_8 * b).powi(3);
        let s = (self.l - 0.089_484_177_5 * a - 1.291_485_548 * b).powi(3);
        [
            4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s,
            -1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s,
            -0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s,
        ]
    }

    fn is_inside_srgb(self) -> bool {
        self.to_linear()
            .into_iter()
            .all(|v| (-1e-4..=1.0 + 1e-4).contains(&v))
    }

    /// The colour in sRGB. Lightness and hue are kept; chroma is lowered by halving 30 times until
    /// the colour exists in sRGB, and what is left is clipped.
    fn to_color(self) -> Color {
        let mut inside = self;
        if !self.is_inside_srgb() {
            let (mut low, mut high) = (0.0, self.c);
            for _ in 0..30 {
                let middle = (low + high) / 2.0;
                if (Self { c: middle, ..self }).is_inside_srgb() {
                    low = middle;
                } else {
                    high = middle;
                }
            }
            inside.c = low;
        }
        let [r, g, b] = inside.to_linear().map(|v| byte(gamma(v.clamp(0.0, 1.0)) * 255.0));
        Color::new(r, g, b, u8::MAX)
    }
}

/// `fill` with its lightness moved until it reaches `minimum` on every surface: down in light, up
/// in dark. Hue and chroma stay. The smallest move is found by halving the interval 40 times.
fn move_lightness(fill: Color, below: &[Color], minimum: f64, mode: Mode) -> Color {
    let reaches = |color: Color| below.iter().all(|&surface| contrast(color, surface) >= minimum);
    if reaches(fill) {
        return fill;
    }
    let from = Oklch::from_color(fill);
    let moved = |by: f64| {
        let l = match mode {
            Mode::Light => from.l - by,
            Mode::Dark => from.l + by,
        };
        Oklch { l, ..from }.to_color()
    };
    let mut low = 0.0;
    let mut high = match mode {
        Mode::Light => from.l,
        Mode::Dark => 1.0 - from.l,
    };
    for _ in 0..40 {
        let middle = (low + high) / 2.0;
        if reaches(moved(middle)) {
            high = middle;
        } else {
            low = middle;
        }
    }
    moved(high)
}

#[cfg(test)]
mod tests {
    use super::{Mode, Surfaces, accent_family};
    use pickman_tokens::{Color, Colors};

    #[test]
    fn the_tints_are_the_fill_at_their_alpha_and_not_mixed_with_a_surface() {
        let surfaces = Surfaces {
            page: Colors::LIGHT.background,
            card: Colors::LIGHT.card,
        };
        let family = accent_family(Color::new(0xee, 0x34, 0x3b, 0xff), surfaces, Mode::Light);
        // 0.10 and 0.16 of 255, rounded.
        assert_eq!(family.tint, Color::new(0xee, 0x34, 0x3b, 26));
        assert_eq!(family.tint_hover, Color::new(0xee, 0x34, 0x3b, 41));
    }
}
