//! Whether the keyboard brought the focus. Only then a control shows its focus line.

use std::collections::HashMap;

use egui::{Context, Event, Id, Plugin, Ui, ViewportId};

/// Whether this control has the focus, and the keyboard brought it: Tab, or a key after which the
/// application or a panel gave it the focus. Behind a mouse or a finger it did not.
#[must_use]
pub fn focused_by_key(ctx: &Context, id: Id) -> bool {
    let (window, focused) = now(ctx);
    let source = ctx.plugin_or_default::<Source>();
    let mut source = source.lock();
    let source = source.windows.entry(window).or_default();
    source.see(focused);
    focused == Some(id) && !source.is_by_pointer
}

/// Gives a control the focus because the pointer has pressed it.
pub fn focus_by_pointer(ctx: &Context, id: Id) {
    ctx.memory_mut(|memory| memory.request_focus(id));
    let source = ctx.plugin_or_default::<Source>();
    let mut source = source.lock();
    let source = source.windows.entry(ctx.viewport_id()).or_default();
    source.focused = Some(id);
    source.is_by_pointer = true;
}

fn now(ctx: &Context) -> (ViewportId, Option<Id>) {
    (ctx.viewport_id(), ctx.memory(|memory| memory.focused()))
}

/// Where the focus of each window came from.
#[derive(Default)]
struct Source {
    windows: HashMap<ViewportId, OfWindow>,
}

#[derive(Default)]
struct OfWindow {
    /// What had the focus when it was last looked at.
    focused: Option<Id>,
    /// Whether the pointer brought it there.
    is_by_pointer: bool,
    /// Whether the user touched the pointer last, and not the keyboard.
    pointer_was_last: bool,
}

impl OfWindow {
    fn see(&mut self, focused: Option<Id>) {
        if self.focused != focused {
            self.focused = focused;
            self.is_by_pointer = self.pointer_was_last;
        }
    }
}

impl Plugin for Source {
    fn debug_name(&self) -> &'static str {
        "pickman focus"
    }

    fn on_begin_pass(&mut self, ui: &mut Ui) {
        let window = ui.ctx().viewport_id();
        ui.input(|input| {
            self.windows
                .retain(|window, _| input.raw.viewports.contains_key(window));
            let window = self.windows.entry(window).or_default();
            for event in &input.events {
                match event {
                    Event::PointerButton { pressed: true, .. } => window.pointer_was_last = true,
                    // A screen reader moves the focus as the keyboard does.
                    Event::Key { pressed: true, .. } | Event::AccessKitActionRequest(_) => {
                        window.pointer_was_last = false;
                    }
                    _ => (),
                }
            }
        });
    }

    fn on_end_pass(&mut self, ui: &mut Ui) {
        // Also what has the focus and is no control of the kit counts as a place where it was.
        let (window, focused) = now(ui.ctx());
        self.windows.entry(window).or_default().see(focused);
    }
}
