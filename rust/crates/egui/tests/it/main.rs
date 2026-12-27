//! The integration tests of pickman-egui.

mod components;
mod drawing;
mod fonts;
mod frames;
mod moving;
mod names;
mod part;
mod reports;
mod theme;

#[test]
fn the_crate_carries_the_values_of_the_kit() {
    assert_eq!(pickman_tokens::Radius::BASE.panel, 16.0);
}
