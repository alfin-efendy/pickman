//! What an application draws inside a component, where its size decides about the place of something else.

use egui::emath::GuiRounding as _;
use egui::layers::ShapeIdx;
use egui::{Align, Context, Id, LayerId, Layout, Pos2, Rect, Sense, Shape, Ui, UiBuilder, Vec2};

use super::kept::{keep, kept};
use super::look::Content;
use super::part::{hide_parts, marked};
use super::press::{next_shape, own_place};

/// Sizes that differ less are the same.
const NEAR: f32 = 0.01;

/// The smallest step in which egui places something.
const STEP: f32 = egui::emath::GUI_ROUNDING;

/// The size of a content, as the last pass has found it.
#[derive(Clone, Copy)]
struct Known {
    size: Vec2,
    found: Found,
    /// How much it may differ from the size that is drawn. egui rounds a place, so nobody can work it out exactly.
    near: f32,
}

/// How the size of a content was found.
#[derive(Clone, Copy, PartialEq)]
enum Found {
    /// By laying it out.
    Exactly,
    /// It got lower, and its height is that of the highest widget in it. The next pass proves it.
    ByWidgets,
    /// It got lower, and nobody knows by how much.
    NotYet,
}

/// A content that was drawn.
#[derive(Clone, Copy, Debug)]
pub struct DrawnContent {
    pub place: Rect,
    /// Whether it is seen in this frame. In a wrong place it is not.
    pub is_shown: bool,
}

/// The size that a content had when it was last drawn, and nothing before the first time.
#[must_use]
pub fn known_size(ctx: &Context, id: Id) -> Vec2 {
    kept::<Known>(ctx, id).map_or(Vec2::ZERO, |known| known.size)
}

/// The content will have this size in this pass, although it had another one in the last. For whoever changes it.
pub(crate) fn expect_size(ctx: &Context, id: Id, size: Vec2) {
    if let Some(known) = kept::<Known>(ctx, id) {
        let near = 2.0 * STEP;
        keep(ctx, id, Known { size, near, ..known });
    }
}

/// Draws a content from `at` on, as a row whose entries are centred. It may be as wide as `width`.
///
/// Whoever draws it has laid out everything with `known_size`. When it has another size now, egui throws the pass
/// away and draws the frame once more, so nobody sees something in a wrong place. Where egui draws no further
/// pass, the content is neither seen nor pressed in this frame, and comes in the next one.
pub fn draw_content(ui: &mut Ui, id: Id, at: Pos2, width: f32, draw: Content<'_>) -> DrawnContent {
    let ctx = ui.ctx().clone();
    let last = kept::<Known>(&ctx, id);
    // egui centres each entry in the height of the room, and takes all of that for used. So the room is one step
    // lower than the content was: when it is filled and no more, the content has got lower.
    let room = match last {
        Some(Known { size, found, .. }) if found != Found::NotYet => (size.y - STEP).max(0.0),
        _ => 0.0,
    };
    let at = at.round_ui();
    let before = Before::now(ui);
    let place = UiBuilder::new()
        .id_salt("content")
        .max_rect(Rect::from_min_size(at, Vec2::new(width.max(0.0), room)))
        .layout(Layout::left_to_right(Align::Center));
    let mut place = ui.new_child(place);
    draw(&mut place);
    let mut size = place.min_rect().size();

    let is_filled = room > 0.0 && (size.y - room).abs() < STEP / 2.0;
    let mut found = Found::Exactly;
    if is_filled {
        let highest = before.highest_widget(ui, room - NEAR);
        found = Found::NotYet;
        if let (Some(highest), Some(Found::Exactly)) = (highest, last.map(|last| last.found)) {
            (size.y, found) = (highest, Found::ByWidgets);
        }
    }
    let near = NEAR;
    keep(&ctx, id, Known { size, found, near });

    let is_right = !is_filled
        && match last {
            Some(last) => last.found != Found::NotYet && (size - last.size).abs().max_elem() <= last.near,
            None => size == Vec2::ZERO,
        };
    if !is_right {
        ctx.request_discard("a content has another size");
        // Where egui draws no second pass, it is right in the next frame.
        ctx.request_repaint();
    }
    let is_shown = is_right || ctx.will_discard();
    if !is_shown {
        before.hide(ui, id);
    }
    DrawnContent {
        place: Rect::from_min_size(at, size),
        is_shown,
    }
}

/// How much there was before a content was drawn.
struct Before {
    layer: LayerId,
    shape: ShapeIdx,
    widgets: usize,
    parts: usize,
}

impl Before {
    fn now(ui: &Ui) -> Self {
        let (ctx, layer) = (ui.ctx(), ui.layer_id());
        Self {
            layer,
            shape: next_shape(ctx, layer),
            widgets: ctx.viewport(|viewport| viewport.this_pass.widgets.get_layer(layer).count()),
            parts: marked(ctx),
        }
    }

    /// How high the highest widget is that has been drawn since and does not fill the room.
    fn highest_widget(&self, ui: &Ui, room: f32) -> Option<f32> {
        let places: Vec<_> = ui.ctx().viewport(|viewport| {
            let widgets = viewport
                .this_pass
                .widgets
                .get_layer(self.layer)
                .skip(self.widgets);
            widgets.map(|widget| (widget.id, widget.rect)).collect()
        });
        // The press area of a small control is higher than the control.
        let places = places
            .into_iter()
            .map(|(id, area)| own_place(ui.ctx(), id).unwrap_or(area));
        let heights = places
            .filter(|place| place.is_finite())
            .map(|place| place.height());
        heights.filter(|height| *height < room).reduce(f32::max)
    }

    /// Takes away what has been painted since, and lets nothing of it be pressed.
    fn hide(&self, ui: &Ui, id: Id) {
        let ctx = ui.ctx();
        let end = next_shape(ctx, self.layer);
        ctx.graphics_mut(|graphics| {
            let shapes = graphics.entry(self.layer);
            for index in self.shape.0..end.0 {
                shapes.mutate_shape(ShapeIdx(index), |clipped| clipped.shape = Shape::Noop);
            }
        });
        let pressed: Vec<_> = ctx.viewport(|viewport| {
            let widgets = viewport
                .this_pass
                .widgets
                .get_layer(self.layer)
                .skip(self.widgets);
            let pressed = widgets.filter(|widget| widget.sense.interactive());
            pressed.map(|widget| widget.interact_rect).collect()
        });
        // egui gives the press of the next frame to what lies on top in this one.
        for (index, place) in pressed.into_iter().enumerate() {
            if place.is_positive() {
                ui.interact(place, id.with(("hidden", index)), Sense::CLICK | Sense::DRAG);
            }
        }
        hide_parts(ctx, self.parts);
    }
}
