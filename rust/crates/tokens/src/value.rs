//! The value types that the generated tokens are made of.

/// An sRGB colour with 8 bits per channel. `a` is the alpha the design writes.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Hash)]
pub struct Color {
    pub r: u8,
    pub g: u8,
    pub b: u8,
    pub a: u8,
}

impl Color {
    #[must_use]
    pub const fn new(r: u8, g: u8, b: u8, a: u8) -> Self {
        Self { r, g, b, a }
    }

    /// Whether the colour hides whatever lies below it.
    #[must_use]
    pub const fn is_opaque(&self) -> bool {
        self.a == u8::MAX
    }
}

/// The four numbers of a cubic bezier curve.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Cubic {
    pub x1: f32,
    pub y1: f32,
    pub x2: f32,
    pub y2: f32,
}

impl Cubic {
    #[must_use]
    pub const fn new(x1: f32, y1: f32, x2: f32, y2: f32) -> Self {
        Self { x1, y1, x2, y2 }
    }
}

/// A shadow, with the parts the design writes: offset, blur, spread and colour.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct BoxShadow {
    pub color: Color,
    pub offset_x: f32,
    pub offset_y: f32,
    pub blur: f32,
    pub spread: f32,
}

#[cfg(test)]
mod tests {
    use super::Color;

    #[test]
    fn a_colour_without_alpha_is_opaque() {
        assert!(Color::new(0x17, 0x17, 0x17, 0xff).is_opaque());
        assert!(!Color::new(0x17, 0x17, 0x17, 0x40).is_opaque());
    }
}
