//! The marks by which the cases of a contract find the parts of a component. In an application nobody
//! asks for them, and nothing is kept.

use std::collections::HashMap;

use egui::{Context, Id, Plugin, Rect, Response, Sense, Ui, ViewportId};

/// A part as the last frame has drawn it. Places are in points of the window.
#[derive(Clone, Debug)]
pub struct Part {
    /// As a case writes it, such as `row/large` or `field.control`.
    pub name: String,
    pub id: Id,
    pub rect: Rect,
    /// The piece of it that can be seen. None when it is cut off, lies outside the window or has no
    /// opacity.
    pub seen: Option<Rect>,
}

/// What the last frame has drawn.
#[derive(Clone, Debug, Default)]
pub struct Drawn {
    /// Every part, in the order in which they were marked.
    pub parts: Vec<Part>,
    /// Where other components stand, by their ids in the tree for screen readers.
    pub others: Vec<Id>,
}

/// Marks a part with its name in the contract, as in `part(ui, "row/large", &response)`. `ui` is the one
/// it is drawn in. What is not drawn is not marked.
pub fn part(ui: &Ui, name: &str, response: &Response) {
    in_record(ui.ctx(), |record| {
        // The clip and the place of a layer that is moved are those of the layer.
        let to_window = ui.ctx().layer_transform_to_global(ui.layer_id());
        let to_window = |rect: Rect| to_window.map_or(rect, |transform| transform * rect);
        let rect = to_window(response.rect);
        let seen = rect
            .intersect(to_window(ui.clip_rect()))
            .intersect(ui.ctx().content_rect());
        let is_seen = ui.is_visible() && ui.opacity() > 0.0 && seen.is_positive();
        let name = match record.uses.last() {
            Some(component) => format!("{component}.{name}"),
            None => name.to_owned(),
        };
        record.drawn.parts.push(Part {
            name,
            id: response.id,
            rect,
            seen: is_seen.then_some(seen),
        });
    });
}

/// Marks a part that is only drawn, or no more than a place.
pub(crate) fn mark(ui: &Ui, name: &str, id: Id, place: Rect) {
    part(ui, name, &ui.interact(place, id, Sense::empty()));
}

/// Draws another component of the kit, whose parts then belong to `name`: its `control` is
/// `field.control` for a case. A fixture takes the name from `uses` of the contract.
pub fn use_as<R>(ui: &mut Ui, name: &str, draw: impl FnOnce(&mut Ui) -> R) -> R {
    let scope = ui.scope(|ui| {
        in_record(ui.ctx(), |record| {
            record.uses.push(name.to_owned());
            record.drawn.others.push(ui.unique_id());
        });
        let drawn = draw(ui);
        in_record(ui.ctx(), |record| {
            record.uses.pop();
        });
        drawn
    });
    scope.inner
}

/// From now on, the parts of each frame are kept.
pub fn record_parts(ctx: &Context) {
    ctx.add_plugin(Records::default());
}

/// The parts of the last frame of this window, and nothing without `record_parts`. Outside of every window it is
/// the first one that counts.
#[must_use]
pub fn drawn(ctx: &Context) -> Drawn {
    let mut drawn = Drawn::default();
    in_record(ctx, |record| drawn = record.drawn.clone());
    drawn
}

/// How many parts are marked in this frame until now.
pub(super) fn marked(ctx: &Context) -> usize {
    let mut count = 0;
    in_record(ctx, |record| count = record.drawn.parts.len());
    count
}

/// Nothing is seen of the parts that were marked behind the first `count` ones.
pub(super) fn hide_parts(ctx: &Context, count: usize) {
    in_record(ctx, |record| {
        for part in record.drawn.parts.iter_mut().skip(count) {
            part.seen = None;
        }
    });
}

/// One can be drawn in the middle of another.
#[derive(Default)]
struct Records {
    windows: HashMap<ViewportId, Record>,
}

#[derive(Default)]
struct Record {
    /// The components that are being drawn, the innermost one last.
    uses: Vec<String>,
    drawn: Drawn,
}

impl Plugin for Records {
    fn debug_name(&self) -> &'static str {
        "pickman parts"
    }

    fn on_begin_pass(&mut self, ui: &mut Ui) {
        self.windows.insert(ui.ctx().viewport_id(), Record::default());
    }
}

fn in_record(ctx: &Context, change: impl FnOnce(&mut Record)) {
    if let Some(records) = ctx.plugin_opt::<Records>() {
        change(records.lock().windows.entry(ctx.viewport_id()).or_default());
    }
}
