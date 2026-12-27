//! What the user has touched last: the pointer or the keyboard.

use std::collections::HashSet;

use egui::{Context, Event, Ui, ViewportId};

use super::kit::with_kit;

/// The windows in which it was the pointer.
#[derive(Default)]
pub(super) struct Touched {
    by_pointer: HashSet<ViewportId>,
}

impl Touched {
    /// At the begin of a frame.
    pub fn see(&mut self, ui: &Ui) {
        let window = ui.ctx().viewport_id();
        ui.input(|input| {
            self.by_pointer
                .retain(|window| input.raw.viewports.contains_key(window));
            for event in &input.events {
                match event {
                    Event::PointerButton { pressed: true, .. } => {
                        self.by_pointer.insert(window);
                    }
                    // A screen reader moves the focus as the keyboard does.
                    Event::Key { pressed: true, .. } | Event::AccessKitActionRequest(_) => {
                        self.by_pointer.remove(&window);
                    }
                    _ => (),
                }
            }
        });
    }
}

/// Whether the user has touched the pointer last in this window, and not the keyboard. A focus that the
/// application gives then came by the pointer, and shows no line.
///
/// The kit looks for it from `Theme::apply` on, and not only from its first control on: that one can come with
/// the very click that opens it.
#[must_use]
pub fn pointer_was_last(ctx: &Context) -> bool {
    let window = ctx.viewport_id();
    with_kit(ctx, |kit| kit.touched.by_pointer.contains(&window))
}
