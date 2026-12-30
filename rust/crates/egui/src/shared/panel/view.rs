//! Which piece of a high content a panel shows, for a user who has no wheel.

use egui::style::ScrollAnimation;
use egui::{Context, Event, Id, Key, Modifiers, Rect, Ui, WidgetRect, vec2};

use super::{PanelOptions, PanelState};
use crate::shared::focus::leaves_arrows;
use crate::shared::press::{bring_into_view, keep_focus};
use crate::theme::Theme;

impl PanelState {
    /// Behind the content, which stands in `ui`: takes the keys that scroll, and brings what gets the focus
    /// into `view`, the piece of the window that shows the content.
    pub(super) fn show_focus(&mut self, ui: &Ui, id: Id, options: &PanelOptions<'_>, view: Rect) {
        let ctx = ui.ctx();
        let focused = ctx.memory(|memory| memory.focused());
        if focused == Some(id) {
            keep_focus(ctx, id);
        }
        let focused = focused.and_then(|focused| self.widget(ctx, focused));
        if let Some(focused) = focused {
            scroll_with_keys(ui, focused.id, view);
        }
        let focused = focused.filter(|focused| focused.id != id);
        if let Some(claim) = self.claim {
            // It opens. The control may stand far down.
            let first = || self.first_focus(ctx, id, options).map(|(_, place)| place);
            let place = if claim.holds(ctx, options) {
                first()
            } else {
                focused.map(|focused| focused.rect)
            };
            if let Some(place) = place {
                bring_into_view(ui, place);
            }
        }
    }

    /// What this pass has drawn under this id in the layer of the panel.
    fn widget(&self, ctx: &Context, id: Id) -> Option<WidgetRect> {
        let widget = ctx.viewport(|viewport| viewport.this_pass.widgets.get(id).copied());
        widget.filter(|widget| widget.layer_id == self.layer)
    }
}

/// Scrolls with the keys that neither the control with the focus nor egui has used. A control of the kit takes a key out of
/// the events when it uses it.
fn scroll_with_keys(ui: &Ui, focused: Id, view: Rect) {
    let ctx = ui.ctx();
    // It uses every key, and leaves them all in the events.
    if ctx.text_edit_focused() {
        return;
    }
    let are_free = leaves_arrows(ctx, focused);
    let line = Theme::of(ctx).text.body_line;
    let all = ui.min_rect();
    let most = (all.height() - view.height()).max(0.0);
    let before = view.top() - all.top();
    let after = ui.input(|input| {
        let mut at = before;
        for event in &input.events {
            let Event::Key {
                key,
                pressed: true,
                modifiers: Modifiers::NONE,
                ..
            } = event
            else {
                continue;
            };
            at = match key {
                Key::ArrowUp if are_free => at - line,
                Key::ArrowDown if are_free => at + line,
                Key::PageUp => at - view.height(),
                Key::PageDown => at + view.height(),
                Key::Home => 0.0,
                Key::End => most,
                _ => continue,
            }
            .clamp(0.0, most);
        }
        at
    });
    if after != before {
        ui.scroll_with_delta_animation(vec2(0.0, before - after), ScrollAnimation::none());
    }
}
