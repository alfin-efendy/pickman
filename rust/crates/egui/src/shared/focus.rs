//! Whether the keyboard brought the focus. Only then a control shows its focus line.

use std::collections::HashMap;

use egui::{Context, Id, Plugin, Ui, ViewportId};

use crate::theme::pointer_was_last;

/// Whether this control has the focus, and the keyboard brought it: Tab, or a key after which the
/// application or a panel gave it the focus. Behind a mouse or a finger it did not.
#[must_use]
pub fn focused_by_key(ctx: &Context, id: Id) -> bool {
    let (window, focused, by_pointer) = now(ctx);
    let source = ctx.plugin_or_default::<Source>();
    let mut source = source.lock();
    let source = source.windows.entry(window).or_default();
    source.see(focused, by_pointer);
    focused == Some(id) && !source.is_by_pointer
}

/// Whether this control has the focus, or something that stands in it, such as an item of a group.
pub(crate) fn has_focus_inside(ctx: &Context, control: Id) -> bool {
    let focused = ctx.memory(|memory| memory.focused());
    ctx.viewport(|viewport| {
        let mut at = focused;
        while let Some(id) = at {
            if id == control {
                return true;
            }
            let parent = viewport.this_pass.widgets.get(id).map(|widget| widget.parent_id);
            // The outermost one is its own parent.
            at = parent.filter(|parent| *parent != id);
        }
        false
    })
}

/// What had the focus when this pass began, before any control was drawn and Tab led on from there. It is known from the
/// first pass on behind which somebody has asked.
pub(super) fn focused_at_start(ctx: &Context) -> Option<Id> {
    let source = ctx.plugin_or_default::<Source>();
    let source = source.lock();
    source.windows.get(&ctx.viewport_id())?.at_start
}

/// Gives a control the focus because the pointer has pressed it.
pub fn focus_by_pointer(ctx: &Context, id: Id) {
    ctx.memory_mut(|memory| memory.request_focus(id));
    let source = ctx.plugin_or_default::<Source>();
    let mut source = source.lock();
    let source = source.windows.entry(ctx.viewport_id()).or_default();
    source.focused = Some(id);
    source.is_by_pointer = true;
    source.pressed = Some(id);
}

/// Gives a control the focus because a key or a screen reader has pressed it.
pub(super) fn focus_by_key(ctx: &Context, id: Id) {
    ctx.memory_mut(|memory| memory.request_focus(id));
    let source = ctx.plugin_or_default::<Source>();
    source
        .lock()
        .windows
        .entry(ctx.viewport_id())
        .or_default()
        .pressed = Some(id);
}

/// Whether a press in this frame has brought the focus here, and not a wish of the application.
pub(super) fn focused_by_press(ctx: &Context, id: Id) -> bool {
    let source = ctx.plugin_opt::<Source>();
    source.is_some_and(|source| {
        let source = source.lock();
        let source = source.windows.get(&ctx.viewport_id());
        source.is_some_and(|source| source.pressed == Some(id))
    })
}

/// egui does not move the focus from this control with an arrow key.
pub(super) fn leave_arrows(ctx: &Context, id: Id) {
    let source = ctx.plugin_or_default::<Source>();
    let mut source = source.lock();
    source.windows.entry(ctx.viewport_id()).or_default().leaves_arrows = Some(id);
}

/// Whether an arrow key is free while this control has the focus: egui does not use it. When the control itself does,
/// it takes the key out of the events.
pub(super) fn leaves_arrows(ctx: &Context, id: Id) -> bool {
    let source = ctx.plugin_opt::<Source>();
    source.is_some_and(|source| {
        let source = source.lock();
        let source = source.windows.get(&ctx.viewport_id());
        source.is_some_and(|source| source.leaves_arrows == Some(id))
    })
}

/// The window, what has the focus there, and whether the pointer was touched last.
fn now(ctx: &Context) -> (ViewportId, Option<Id>, bool) {
    let focused = ctx.memory(|memory| memory.focused());
    (ctx.viewport_id(), focused, pointer_was_last(ctx))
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
    /// What had it when this pass began.
    at_start: Option<Id>,
    /// The control that a press in this frame gave the focus.
    pressed: Option<Id>,
    /// The control from which this pass leads no arrow key away.
    leaves_arrows: Option<Id>,
}

impl OfWindow {
    fn see(&mut self, focused: Option<Id>, by_pointer: bool) {
        if self.focused != focused {
            self.focused = focused;
            self.is_by_pointer = by_pointer;
        }
    }
}

impl Plugin for Source {
    fn debug_name(&self) -> &'static str {
        "pickman focus"
    }

    fn on_begin_pass(&mut self, ui: &mut Ui) {
        ui.input(|input| {
            self.windows
                .retain(|window, _| input.raw.viewports.contains_key(window));
        });
        let (window, focused, _) = now(ui.ctx());
        self.windows.entry(window).or_default().at_start = focused;
    }

    fn on_end_pass(&mut self, ui: &mut Ui) {
        let is_last = !ui.ctx().will_discard();
        // Also what has the focus and is no control of the kit counts as a place where it was.
        let (window, focused, by_pointer) = now(ui.ctx());
        let window = self.windows.entry(window).or_default();
        window.see(focused, by_pointer);
        window.pressed = window.pressed.filter(|_| !is_last);
        window.leaves_arrows = None;
    }
}
