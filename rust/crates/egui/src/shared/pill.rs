//! The pill behind the chosen entry of a row, as Toggle Group and Tabs have it.

use egui::{Id, Pos2, Rect, Sense, Ui, UiBuilder};

use super::follow::following;
use super::look::Movement;
use super::part::part;
use super::surface::Surface;

/// Where a pill goes.
#[derive(Clone, Copy, Debug)]
pub struct PillTarget {
    /// The entry that it stands behind. It glides when this is another one.
    pub entry: Id,
    /// The place of that entry.
    pub rect: Rect,
    /// The start of the row. What moves it, such as a list that scrolls, takes the pill along.
    pub origin: Pos2,
    /// How much of the pill is there, from none to all of it.
    pub presence: f32,
}

/// What a pill looks like, and how it moves.
#[derive(Clone, Copy, Debug)]
pub struct PillLook {
    pub surface: Surface,
    pub x: &'static Movement,
    pub width: &'static Movement,
}

/// Draws the pill over the entries, and with `draw` once more what stands on them, in the colour that it has in
/// the pill. Nothing of that is seen outside of it, so a text changes its colour exactly at the edge of the pill.
/// That edge is a straight line, because egui cuts at no other.
pub fn pill(ui: &mut Ui, id: Id, target: PillTarget, look: PillLook, draw: impl FnOnce(&mut Ui)) {
    let PillTarget { entry, rect, .. } = target;
    let origin = target.origin.x;
    let left = origin + following(ui, id.with("x"), entry, rect.left() - origin, look.x);
    let width = following(ui, id.with("width"), entry, rect.width(), look.width);
    let place = Rect::from_x_y_ranges(left..=left + width.max(0.0), rect.y_range());
    let mut inside = ui.new_child(UiBuilder::new().max_rect(place));
    inside.multiply_opacity(target.presence);
    part(&inside, "pill", &inside.interact(place, id, Sense::empty()));
    look.surface.paint(&inside, id, place);
    inside.shrink_clip_rect(place);
    draw(&mut inside);
}
