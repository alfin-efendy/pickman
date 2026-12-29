//! The integration tests of pickman-behavior.

mod json;
mod vectors;

#[test]
fn the_crate_carries_the_values_of_the_kit() {
    assert_eq!(pickman_tokens::Space::BASE.s8, 8.0);
}
