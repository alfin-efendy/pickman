//! The integration tests of pickman-egui.

mod components;
mod fonts;

#[test]
fn the_crate_carries_the_values_of_the_kit() {
    assert_eq!(pickman_tokens::Radius::BASE.panel, 16.0);
}
