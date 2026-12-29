//! The marks by which the cases of a contract find the parts of a component. In an application nobody
//! asks for them, and nothing is kept.

use egui::{Context, Id, Plugin, Rect, Response, Ui};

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
    ctx.add_plugin(Record::default());
}

/// The parts of the last frame, and nothing without `record_parts`.
#[must_use]
pub fn drawn(ctx: &Context) -> Drawn {
    let record = ctx.plugin_opt::<Record>();
    record.map_or_else(Drawn::default, |record| record.lock().drawn.clone())
}

#[derive(Default)]
struct Record {
    /// The components that are being drawn, the innermost one last.
    uses: Vec<String>,
    drawn: Drawn,
}

impl Plugin for Record {
    fn debug_name(&self) -> &'static str {
        "pickman parts"
    }

    fn on_begin_pass(&mut self, _: &mut Ui) {
        *self = Self::default();
    }
}

fn in_record(ctx: &Context, change: impl FnOnce(&mut Record)) {
    if let Some(record) = ctx.plugin_opt::<Record>() {
        change(&mut record.lock());
    }
}
