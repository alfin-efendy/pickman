//! What an application draws inside a component, where its size decides about the place of something else.

use egui::{Align, Context, Id, Layout, Pos2, Rect, Ui, UiBuilder, Vec2};

use super::look::Content;

/// Sizes that differ less are the same.
const NEAR: f32 = 0.01;

/// The size that a content had when it was last drawn, and nothing before the first time.
#[must_use]
pub fn known_size(ctx: &Context, id: Id) -> Vec2 {
    ctx.data(|data| data.get_temp(id)).unwrap_or_default()
}

/// Draws a content from `at` on, as a row whose entries are centred, and gives its place. It may be as wide as
/// `width`.
///
/// Whoever draws it has laid out everything with `known_size`. When it has another size now, egui throws the pass
/// away and draws the frame once more, so nobody sees something in a wrong place.
pub fn draw_content(ui: &mut Ui, id: Id, at: Pos2, width: f32, draw: Content<'_>) -> Rect {
    let known = known_size(ui.ctx(), id);
    let room = Vec2::new(width.max(0.0), known.y);
    let place = UiBuilder::new()
        .id_salt("content")
        .max_rect(Rect::from_min_size(at, room))
        .layout(Layout::left_to_right(Align::Center));
    let mut place = ui.new_child(place);
    draw(&mut place);
    let size = place.min_rect().size();
    if (size - known).abs().max_elem() > NEAR {
        ui.data_mut(|data| data.insert_temp(id, size));
        ui.ctx().request_discard("a content has another size");
        // Where egui draws no second pass, it is right in the next frame.
        ui.ctx().request_repaint();
    }
    Rect::from_min_size(at, size)
}
