//! Controls that come before another one in the order of Tab and are drawn behind it.

use egui::{Context, FocusDirection, Id, LayerId, Ui};

use super::kept::{keep, kept};

/// egui goes with Tab from control to control in the order in which they are drawn. The Buttons before the Input of an
/// Input Group are drawn behind it, because only then they know whether it is disabled. So they hold their places
/// in that order before it, by the ids of the last frame.
pub(crate) struct DrawnLate {
    id: Id,
    /// Those that took the focus in the last frame.
    stops: Vec<Id>,
}

/// The controls of the last frame that take the focus with Tab.
#[derive(Clone)]
struct Stops(Vec<Id>);

impl DrawnLate {
    /// Called where the controls stand in the order.
    pub fn stand_here(ui: &Ui, id: Id) -> Self {
        let stops = kept::<Stops>(ui.ctx(), id).map_or_else(Vec::new, |Stops(stops)| stops);
        for stop in &stops {
            stand(ui.ctx(), *stop, ui.layer_id());
        }
        Self { id, stops }
    }

    /// Draws them. `before` is the control that they come before, when it takes the focus.
    pub fn show<R>(self, ui: &mut Ui, before: Option<Id>, draw: impl FnOnce(&mut Ui) -> R) -> R {
        let ctx = ui.ctx().clone();
        let layer = ui.layer_id();
        let focused = || ctx.memory(|memory| memory.focused());
        let go_on = |from: Id| {
            // egui gives the focus to the next control that is drawn, when the one that has it meets a Tab.
            ctx.memory_mut(|memory| memory.move_focus(FocusDirection::Next));
            stand(&ctx, from, layer);
        };

        // When Tab has just left the control before, egui waits for the next one, and that is not one of these. It
        // gives the focus to a stand-in instead, who passes it on afterwards.
        let stand_in = self.id.with("stand-in");
        if before.is_some() {
            stand(&ctx, stand_in, layer);
        } else if let Some(stop) = focused().filter(|focused| self.stops.contains(focused)) {
            // Tab has come to one that is disabled in this very frame.
            let by_tab = ctx.memory(|memory| {
                let is_new = !memory.had_focus_last_frame(stop);
                is_new
                    && memory
                        .focused_via()
                        .is_some_and(|via| via != FocusDirection::None)
            });
            if by_tab {
                go_on(stop);
            }
        }

        let widgets =
            |ctx: &Context| ctx.viewport(|viewport| viewport.this_pass.widgets.get_layer(layer).count());
        let count = widgets(&ctx);
        let drawn = draw(ui);
        let stops: Vec<_> = ctx.viewport(|viewport| {
            let widgets = viewport.this_pass.widgets.get_layer(layer).skip(count);
            let stops = widgets.filter(|widget| widget.enabled && widget.sense.is_focusable());
            stops.map(|widget| widget.id).collect()
        });

        let is_gone = |id: &Id| self.stops.contains(id) && !stops.contains(id);
        if focused() == Some(stand_in) {
            go_on(stand_in);
        } else if let Some(before) = before {
            if focused().as_ref().is_some_and(is_gone) {
                ctx.memory_mut(|memory| memory.request_focus(before));
            }
            // Shift and Tab go from the next control back to that one, and not to the last of these.
            stand(&ctx, before, layer);
        }
        keep(&ctx, self.id, Stops(stops));
        drawn
    }
}

/// Takes a place in the order of Tab.
fn stand(ctx: &Context, id: Id, layer: LayerId) {
    ctx.memory_mut(|memory| memory.interested_in_focus(id, layer));
}
