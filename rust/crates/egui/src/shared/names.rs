//! What a Label gives to its control: its name and its press.

use egui::{Context, Id, Plugin, Ui, ViewportId};

use super::focus::{focus_by_pointer, is_focus_held};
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

/// Tells a control that the part which stands for it was pressed. It has the focus in the next frame, wherever it
/// stands. It changes only when it asks for that with `by_label` of its `PressOptions`, as a Checkbox and a Switch
/// do. When it has gone in this frame, the press goes to `other`, or to nobody. Only `hand_on` calls this.
pub(super) fn press_control_or(ctx: &Context, control: Id, other: Option<Id>) {
    let names = ctx.plugin_or_default::<Names>();
    let press = (ctx.viewport_id(), control, other);
    names.lock().presses.push(press);
    ctx.request_repaint();
}

/// Whether a control takes a press now, when it is drawn already. A group does when one of its entries does.
pub(crate) fn takes_press(ctx: &Context, control: Id) -> bool {
    enabled(ctx, control, false).unwrap_or(true)
}

/// A control disabled in the last pass was still there, and no replacement may take its press.
pub(super) fn took_press(ctx: &Context, control: Id) -> Option<bool> {
    enabled(ctx, control, true)
}

fn enabled(ctx: &Context, control: Id, previous: bool) -> Option<bool> {
    ctx.viewport(|viewport| {
        let pass = if previous {
            &viewport.prev_pass
        } else {
            &viewport.this_pass
        };
        let widgets = &pass.widgets;
        widgets.get(control).map(|control| {
            if !control.enabled || control.sense.interactive() {
                return control.enabled;
            }
            let mut others = widgets.get_layer(control.layer_id);
            others.any(|one| one.enabled && one.sense.interactive() && control.rect.intersects(one.rect))
        })
    })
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
    /// For the next frame, with the control that gets the press when the first one is not there.
    presses: Vec<(ViewportId, Id, Option<Id>)>,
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
        for (_, control, other) in self.presses.extract_if(.., |(of, ..)| *of == window) {
            let control = match (took_press(ui.ctx(), control), other) {
                (Some(true), _) => control,
                (None, Some(other)) if took_press(ui.ctx(), other) == Some(true) => other,
                _ => continue,
            };
            // Not before now: egui takes the focus from what lies beside the click.
            if !is_focus_held(ui.ctx()) {
                focus_by_pointer(ui.ctx(), control);
            }
            self.arrived.push((window, control));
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
