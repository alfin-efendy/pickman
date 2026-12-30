//! `cut_text`: a text on one line that ends with an ellipsis when its room is too small.

use egui::Context;
use pickman_egui::shared::cut_text;
use pickman_egui::theme::TextStyle;

use crate::frames::{frame, rested};

/// How wide the text gets in this room, and whether it is cut.
fn cut(ctx: &Context, text: &str, room: f32) -> (f32, bool) {
    let shown = frame(ctx, 16.0, |ui| {
        let cut = cut_text(ui, text, TextStyle::Label, room);
        (cut.width(), cut.is_cut)
    });
    shown.value
}

#[test]
fn a_text_that_fits_is_as_wide_as_it_is_and_whole() {
    let ctx = rested();
    let (width, is_cut) = cut(&ctx, "Save changes", f32::INFINITY);
    assert!(width > 60.0 && width < 120.0, "{width}");
    assert!(!is_cut);
    // Also in a room that is exactly as wide.
    assert_eq!(cut(&ctx, "Save changes", width), (width, false));
}

#[test]
fn a_text_that_is_wider_than_its_room_is_cut_and_takes_all_of_it() {
    let ctx = rested();
    let (whole, _) = cut(&ctx, "Save changes", f32::INFINITY);
    for room in [whole - 1.0, 60.0, 30.0] {
        let (width, is_cut) = cut(&ctx, "Save changes", room);
        assert!(is_cut, "in {room}");
        // Not only what is left of it: a control would else be narrower than the room it was given.
        assert_eq!(width, room);
    }
}

#[test]
fn a_cut_text_is_never_wider_than_its_room() {
    let ctx = rested();
    let text = "Replace this entry with a much longer value";
    let (whole, _) = cut(&ctx, text, f32::INFINITY);
    let mut room = 20.0;
    while room < whole - 1.0 {
        assert_eq!(cut(&ctx, text, room), (room, true));
        room += 1.0 / 3.0;
    }
}

#[test]
fn a_room_without_any_width_breaks_nothing() {
    let ctx = rested();
    for room in [0.0, -20.0] {
        assert!(cut(&ctx, "Save changes", room).1, "in {room}");
    }
}

#[test]
fn a_line_break_in_the_text_is_a_space() {
    let ctx = rested();
    let one_line = cut(&ctx, "Save changes", f32::INFINITY);
    assert_eq!(cut(&ctx, "Save\nchanges", f32::INFINITY), one_line);
}
