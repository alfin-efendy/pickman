//! The integration tests of pickman-tokens.

use pickman_tokens::{Colors, Motion, Space, Text};

#[test]
fn a_colour_differs_between_light_and_dark() {
    assert_ne!(Colors::LIGHT.background, Colors::DARK.background);
}

#[test]
fn the_accent_is_called_primary() {
    assert!(Colors::LIGHT.primary_fill.is_opaque());
    assert_eq!(Colors::LIGHT.selection.a, 0x40);
}

#[test]
fn sizes_and_motion_are_numbers() {
    assert_eq!(Space::BASE.s16, 16.0);
    assert_eq!(Text::BASE.body_size, 14.0);
    assert_eq!(Motion::BASE.duration_d160.as_millis(), 160);
}
