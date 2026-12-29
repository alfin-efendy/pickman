//! The marks of the parts, as the runner of the cases reads them.

use egui::emath::TSTransform;
use egui::{Context, Rect, Sense, Ui, pos2, vec2};
use pickman_egui::shared::{Part, drawn, part, record_parts, use_as};

use crate::frames::{frame, rested};

const PLACE: Rect = Rect::from_min_max(pos2(20.0, 10.0), pos2(60.0, 30.0));

fn recording() -> Context {
    let ctx = rested();
    record_parts(&ctx);
    ctx
}

fn mark(ui: &Ui, name: &str, rect: Rect) {
    let response = ui.interact(rect, ui.unique_id().with(name), Sense::empty());
    part(ui, name, &response);
}

fn names(ctx: &Context) -> Vec<String> {
    drawn(ctx).parts.into_iter().map(|part| part.name).collect()
}

/// The one part that `draw` marks.
#[track_caller]
fn only(ctx: &Context, draw: impl FnMut(&mut Ui)) -> Part {
    frame(ctx, 16.0, draw);
    let mut parts = drawn(ctx).parts;
    assert_eq!(parts.len(), 1, "{parts:?}");
    parts.remove(0)
}

#[test]
fn a_part_is_found_by_its_name_with_its_id_and_its_place() {
    let ctx = recording();
    let mut id = None;
    let part = only(&ctx, |ui| {
        let response = ui.interact(PLACE, ui.unique_id().with("large"), Sense::click());
        id = Some(response.id);
        part(ui, "row/large", &response);
    });
    assert_eq!((part.name.as_str(), Some(part.id)), ("row/large", id));
    assert_eq!((part.rect, part.seen), (PLACE, Some(PLACE)));
}

#[test]
fn only_the_parts_of_the_last_frame_count() {
    let ctx = recording();
    frame(&ctx, 16.0, |ui| {
        mark(ui, "row/a", PLACE);
        mark(ui, "row/b", PLACE);
    });
    assert_eq!(names(&ctx), ["row/a", "row/b"]);
    frame(&ctx, 32.0, |ui| mark(ui, "row/b", PLACE));
    assert_eq!(names(&ctx), ["row/b"]);
    frame(&ctx, 48.0, |_| ());
    assert!(names(&ctx).is_empty());
}

#[test]
fn an_application_that_asks_for_no_parts_keeps_none() {
    let ctx = rested();
    frame(&ctx, 16.0, |ui| mark(ui, "control", PLACE));
    assert!(names(&ctx).is_empty());
}

#[test]
fn the_parts_of_another_component_carry_the_name_it_is_used_as() {
    let ctx = recording();
    frame(&ctx, 16.0, |ui| {
        mark(ui, "title", PLACE);
        use_as(ui, "field", |ui| {
            mark(ui, "label", PLACE);
            // The names in `uses` stand beside each other, so the innermost one counts.
            use_as(ui, "input", |ui| mark(ui, "control", PLACE));
            mark(ui, "error", PLACE);
        });
        mark(ui, "actions", PLACE);
    });
    let wanted = ["title", "field.label", "input.control", "field.error", "actions"];
    assert_eq!(names(&ctx), wanted);
    assert_eq!(drawn(&ctx).others.len(), 2);
}

#[test]
fn the_piece_that_can_be_seen_ends_at_the_clip_and_at_the_window() {
    let ctx = recording();
    let clipped = |clip: Rect, place: Rect| {
        only(&ctx, |ui| {
            ui.set_clip_rect(clip);
            mark(ui, "row/large", place);
        })
    };
    let left_half = Rect::from_min_max(pos2(0.0, 0.0), pos2(40.0, 100.0));
    let seen = Rect::from_min_max(PLACE.min, pos2(40.0, 30.0));
    let half = clipped(left_half, PLACE);
    assert_eq!((half.rect, half.seen), (PLACE, Some(seen)));
    let above = Rect::from_min_max(pos2(0.0, 40.0), pos2(100.0, 100.0));
    assert_eq!(clipped(above, PLACE).seen, None);
    let outside = PLACE.translate(vec2(-60.0, 0.0));
    assert_eq!(clipped(Rect::EVERYTHING, outside).seen, None);
}

#[test]
fn what_has_no_opacity_or_is_invisible_cannot_be_seen() {
    let ctx = recording();
    let faint = |opacity: f32| {
        only(&ctx, |ui| {
            ui.set_opacity(opacity);
            mark(ui, "panel", PLACE);
        })
    };
    assert_eq!(faint(0.0).seen, None);
    assert_eq!(faint(0.1).seen, Some(PLACE));
    let invisible = only(&ctx, |ui| {
        ui.set_invisible();
        mark(ui, "panel", PLACE);
    });
    assert_eq!(invisible.seen, None);
}

#[test]
fn a_part_in_a_layer_that_is_moved_stands_where_it_is_on_the_screen() {
    let ctx = recording();
    let moved = only(&ctx, |ui| {
        let twice = TSTransform::new(vec2(100.0, 0.0), 2.0);
        ui.ctx().set_transform_layer(ui.layer_id(), twice);
        mark(ui, "panel", PLACE);
    });
    let wanted = Rect::from_min_max(pos2(140.0, 20.0), pos2(220.0, 60.0));
    assert_eq!((moved.rect, moved.seen), (wanted, Some(wanted)));
}
