//! The integration tests of pickman-egui.

mod components;
mod cut_text;
mod drawing;
mod field_scope;
mod fonts;
mod frames;
mod group_row;
mod held_press;
mod late_buttons;
mod late_trigger;
mod moving;
mod names;
mod panel;
mod panel_and_errors;
mod panel_and_fields;
mod panel_events;
mod panel_first_frames;
mod panel_from_the_start;
mod panel_hand_over;
mod panel_in_a_group;
mod panel_room;
mod panel_view;
mod part;
mod press;
mod reports;
mod shares;
mod stage;
mod swipe;
mod text_field;
mod text_frame;
mod theme;
mod windows;

#[test]
fn the_crate_carries_the_values_of_the_kit() {
    assert_eq!(pickman_tokens::Radius::BASE.panel, 16.0);
}
