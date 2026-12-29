//! The integration tests of pickman-tokens.

use pickman_tokens::icons::Icon;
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

#[test]
fn there_is_one_variant_for_each_of_the_14_icons() {
    assert_eq!(Icon::ALL.len(), 14);
    assert!(Icon::ALL.contains(&Icon::Eye));
    assert_eq!((Icon::GRID, Icon::LINE), (16.0, 1.5));
}

#[test]
fn the_chevron_points_down_in_one_line_of_three_points() {
    assert_eq!(Icon::Chevron.lines(), [[[4.0, 6.0], [8.0, 10.0], [12.0, 6.0]]]);
}
