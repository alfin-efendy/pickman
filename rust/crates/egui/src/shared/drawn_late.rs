//! Controls that come before another one in the order of Tab and are drawn behind it.

use egui::{Context, Event, FocusDirection, Id, Key, LayerId, Ui, WidgetRect};

use super::focus::focused_at_start;
use super::kept::{keep, kept};

/// egui goes with Tab from control to control in the order in which they are drawn. The Buttons before the Input of an
/// Input Group are drawn behind it, because only then they know whether it is disabled. Until then nobody knows either
/// which of them are there. So nothing decides beforehand where Tab leads: a stand-in takes the focus in their place
/// and hands it on when they are drawn, and a step back is worked out once more behind them.
pub(crate) struct DrawnLate {
    /// The id of the stand-in.
    id: Id,
    /// Those that took the focus in the last frame, in their order.
    last: Vec<Id>,
    /// Where Tab leads in this pass.
    way: Option<FocusDirection>,
    /// What had the focus when this pass began.
    from: Option<Id>,
}

/// The controls of the last frame that take the focus with Tab.
#[derive(Clone)]
struct Stops(Vec<Id>);

/// The controls that come before this one in the order of Tab, although they are drawn behind it.
#[derive(Clone)]
struct ComeBefore(Vec<Id>);

/// Controls in the order in which Tab goes through them. egui knows only that in which they were drawn.
pub(super) fn in_tab_order(ctx: &Context, drawn: Vec<WidgetRect>) -> Vec<WidgetRect> {
    let mut order: Vec<WidgetRect> = Vec::with_capacity(drawn.len());
    let mut left = drawn;
    while !left.is_empty() {
        let next = left.remove(0);
        if let Some(ComeBefore(late)) = kept::<ComeBefore>(ctx, next.id) {
            order.extend(left.extract_if(.., |widget| late.contains(&widget.id)));
        }
        order.push(next);
    }
    order
}

impl DrawnLate {
    /// Called where the controls stand in the order.
    pub fn stand_here(ui: &Ui, id: Id) -> Self {
        let ctx = ui.ctx();
        let late = Self {
            id,
            last: kept::<Stops>(ctx, id).map_or_else(Vec::new, |Stops(last)| last),
            way: tab(ctx),
            from: focused_at_start(ctx),
        };
        let is_back = late.way == Some(FocusDirection::Previous);
        match focused(ctx) {
            // Tab has left the control before, or nothing had the focus.
            None if !is_back => stand(ctx, id, ui.layer_id()),
            // Nothing had the focus, and in the last frame the stand-in was the last one of the window.
            Some(focused) if focused == id => {
                step_back(ctx, id, ui.layer_id());
                ctx.request_repaint();
            }
            // What stands before all of them has just been drawn. When another one of them comes before this one,
            // it is known behind them.
            Some(focused) if is_back && late.from == Some(focused) && late.last.contains(&focused) => {
                stand(ctx, focused, ui.layer_id());
            }
            _ => {}
        }
        late
    }

    /// Draws them. `before` is the control that they come before, when it takes the focus.
    pub fn show<R>(self, ui: &mut Ui, before: Option<Id>, draw: impl FnOnce(&mut Ui) -> R) -> R {
        let ctx = ui.ctx().clone();
        let layer = ui.layer_id();
        let via = ctx.memory(|memory| memory.focused_via());
        let enters = focused(&ctx) == Some(self.id) && via == Some(FocusDirection::Next);
        if enters {
            step_on(&ctx, self.id, layer);
        } else if before.is_some() && focused(&ctx).is_none() {
            // When Tab has just left the control before, egui waits for the next one, and that is none of these.
            stand(&ctx, self.id, layer);
        }
        let leaves = !enters && focused(&ctx) == Some(self.id);

        let widgets =
            |ctx: &Context| ctx.viewport(|viewport| viewport.this_pass.widgets.get_layer(layer).count());
        let count = widgets(&ctx);
        let drawn = draw(ui);
        let stops: Vec<_> = ctx.viewport(|viewport| {
            let widgets = viewport.this_pass.widgets.get_layer(layer).skip(count);
            let stops = widgets.filter(|widget| widget.enabled && widget.sense.is_focusable());
            stops.map(|widget| widget.id).collect()
        });

        if let Some(before) = before {
            let now = focused(&ctx);
            if enters && now.is_none() {
                self.enter(&ctx, before, layer);
            } else if leaves && now == Some(self.id) {
                self.leave(&ctx, before, layer);
            } else {
                self.stay(&ctx, before, &stops, layer);
            }
            keep(&ctx, before, ComeBefore(stops.clone()));
        }
        keep(&ctx, self.id, Stops(stops));
        drawn
    }

    /// Tab has come, and none of them takes the focus. So it is the turn of the control that they come before. That
    /// is drawn already, and learns of it in the next pass, as with every step back.
    fn enter(&self, ctx: &Context, before: Id, layer: LayerId) {
        stand(ctx, self.id, layer);
        let from = self.from.unwrap_or(self.id);
        ctx.memory_mut(|memory| memory.request_focus(from));
        stand(ctx, before, layer);
        step_back(ctx, from, layer);
        stand(ctx, before, layer);
        ctx.request_repaint();
    }

    /// Tab goes on from the control before, and must not come back to it.
    fn leave(&self, ctx: &Context, before: Id, layer: LayerId) {
        if ctx.memory(|memory| memory.had_focus_last_frame(before)) {
            step_on(ctx, self.id, layer);
            stand(ctx, before, layer);
        } else {
            stand(ctx, before, layer);
            step_on(ctx, self.id, layer);
        }
    }

    /// The focus is on one of them, on the control before or somewhere else.
    fn stay(&self, ctx: &Context, before: Id, stops: &[Id], layer: LayerId) {
        let now = focused(ctx);
        let is_back = self.way == Some(FocusDirection::Previous);
        let is_gone = |id: &Id| self.last.contains(id) && !stops.contains(id);
        let departure = if is_back { now.or(self.from) } else { now };
        if let Some(gone) = departure.filter(is_gone) {
            if is_back {
                // The step back was scheduled before the row. A Button that still stands before the missing one
                // takes precedence over the control outside the group.
                let earlier = self.last.iter().take_while(|stop| **stop != gone);
                if let Some(wanted) = earlier.filter(|stop| stops.contains(stop)).last() {
                    // egui drops the focus when the Button is disabled. Let the stand-in leave in its place.
                    let from = now.unwrap_or_else(|| {
                        ctx.memory_mut(|memory| memory.request_focus(self.id));
                        self.id
                    });
                    stand(ctx, *wanted, layer);
                    step_back(ctx, from, layer);
                    ctx.request_repaint();
                }
            } else {
                let mut behind = self.last.iter().skip_while(|stop| **stop != gone);
                let next = behind.find(|stop| self.way.is_some() && stops.contains(stop));
                ctx.memory_mut(|memory| {
                    memory.move_focus(FocusDirection::None);
                    memory.request_focus(next.copied().unwrap_or(before));
                });
            }
        } else if let Some(now) = now.filter(|now| is_back && self.from == Some(*now)) {
            // egui took what was drawn last before it.
            let order = stops.iter().copied().chain([before]);
            let mut order = order.take_while(|stop| *stop != now);
            let is_one_of_them = now == before || stops.contains(&now);
            if let Some(wanted) = order.by_ref().last().filter(|_| is_one_of_them) {
                stand(ctx, wanted, layer);
                step_back(ctx, now, layer);
            }
        }
        // Shift and Tab go from the next control back to that one, and not to the last of these.
        stand(ctx, before, layer);
    }
}

fn focused(ctx: &Context) -> Option<Id> {
    ctx.memory(|memory| memory.focused())
}

/// Where Tab leads in this pass. As in egui, the last one counts.
pub(super) fn tab(ctx: &Context) -> Option<FocusDirection> {
    ctx.input(|input| {
        input.events.iter().rev().find_map(|event| match event {
            Event::Key {
                key: Key::Tab,
                pressed: true,
                modifiers,
                ..
            } if !modifiers.any() => Some(FocusDirection::Next),
            Event::Key {
                key: Key::Tab,
                pressed: true,
                modifiers,
                ..
            } if modifiers.shift_only() => Some(FocusDirection::Previous),
            _ => None,
        })
    })
}

/// Takes a place in the order of Tab.
fn stand(ctx: &Context, id: Id, layer: LayerId) {
    ctx.memory_mut(|memory| memory.interested_in_focus(id, layer));
}

/// The focus goes from this one to the next control that is drawn.
fn step_on(ctx: &Context, from: Id, layer: LayerId) {
    ctx.memory_mut(|memory| memory.move_focus(FocusDirection::Next));
    stand(ctx, from, layer);
}

/// In the next pass, the focus goes from this one to the control that stood before it last.
fn step_back(ctx: &Context, from: Id, layer: LayerId) {
    ctx.memory_mut(|memory| memory.move_focus(FocusDirection::Previous));
    stand(ctx, from, layer);
}
