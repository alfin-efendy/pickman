//! What a Label gives to its control: its name and its press.

use egui::{Context, Id, Plugin, Ui, ViewportId};

use super::focus::focus_by_pointer;
use crate::theme::report;

/// Gives a control the text of its Label as its name, which wins over its own `label`. It does not matter
/// which of the two is drawn first.
pub fn name_control(ctx: &Context, control: Id, text: &str) {
    let names = ctx.plugin_or_default::<Names>();
    let given = (ctx.viewport_id(), control, text.to_owned());
    names.lock().given.push(given);
}

/// Says that a control has no name of its own. When no Label names it either, development builds report it.
pub fn needs_a_name(ctx: &Context, control: Id, component: &'static str) {
    let names = ctx.plugin_or_default::<Names>();
    let missing = (ctx.viewport_id(), control, component);
    names.lock().missing.push(missing);
}

/// Tells a control that its Label was pressed. It has the focus in the next frame, wherever it stands. It
/// changes only when it asks for that with `by_label` of its `PressOptions`, as a Checkbox and a Switch do.
pub fn press_control(ctx: &Context, control: Id) {
    let names = ctx.plugin_or_default::<Names>();
    names.lock().presses.push((ctx.viewport_id(), control));
    ctx.request_repaint();
}

/// Whether the Label of this control was pressed.
pub(super) fn pressed_by_label(ctx: &Context, control: Id) -> bool {
    let window = ctx.viewport_id();
    let names = ctx.plugin_opt::<Names>();
    names.is_some_and(|names| names.lock().arrived.contains(&(window, control)))
}

#[derive(Default)]
struct Names {
    /// What was said in this frame of each window. One can be drawn in the middle of another.
    given: Vec<(ViewportId, Id, String)>,
    missing: Vec<(ViewportId, Id, &'static str)>,
    /// For the next frame.
    presses: Vec<(ViewportId, Id)>,
    /// For this one.
    arrived: Vec<(ViewportId, Id)>,
}

impl Plugin for Names {
    fn debug_name(&self) -> &'static str {
        "pickman names"
    }

    fn on_begin_pass(&mut self, ui: &mut Ui) {
        let window = ui.ctx().viewport_id();
        self.given.retain(|(of, ..)| *of != window);
        self.missing.retain(|(of, ..)| *of != window);
        self.arrived.retain(|(of, _)| *of != window);
        for press in self.presses.extract_if(.., |(of, _)| *of == window) {
            // Not before now: egui takes the focus from what lies beside the click.
            focus_by_pointer(ui.ctx(), press.1);
            self.arrived.push(press);
        }
    }

    fn on_end_pass(&mut self, ui: &mut Ui) {
        let ctx = ui.ctx();
        let window = ctx.viewport_id();
        for (_, control, component) in self.missing.extract_if(.., |(of, ..)| *of == window) {
            if !self.given.iter().any(|(_, named, _)| *named == control) {
                let message = "it has no `label`, and neither a Field nor a Label names it.";
                report(ctx, component, message);
            }
        }
        for (_, control, text) in self.given.extract_if(.., |(of, ..)| *of == window) {
            // One that is not drawn has no node, and must not get one.
            if ctx.viewport(|viewport| viewport.this_pass.widgets.contains(control)) {
                ctx.accesskit_node_builder(control, |node| node.set_label(text));
            }
        }
    }
}
