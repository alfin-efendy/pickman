//! Which piece of a high content a panel shows, for a user who has no wheel.

use egui::style::ScrollAnimation;
use egui::{Context, Event, Id, Key, Modifiers, Rect, Ui, Vec2, WidgetRect, vec2};

use super::{NEAR, PanelOptions, PanelState};
use crate::shared::focus::leaves_arrows;
use crate::shared::press::{bring_into_view, keep_focus, with_line};
use crate::theme::Theme;

/// The control with the focus, as the last pass has shown it.
#[derive(Clone, Copy)]
pub(super) struct Followed {
    control: Id,
    /// What only a new layout changes: its place in the content, and how much of the content is seen at once.
    place: Rect,
    view: Vec2,
    /// How much of it was not seen.
    hidden: Vec2,
    /// How far the content was scrolled, and whether the kit has just asked for another place.
    scrolled: Vec2,
    is_asked: bool,
}

impl PanelState {
    /// Behind the content, which stands in `ui`: takes the keys that scroll, and keeps the control with the focus in
    /// `view`, the piece of the window that shows the content.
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
        let followed = focused.map(|focused| follow(ui, &focused, view, self.followed));
        self.followed = followed.map(|now| match self.claim {
            // As it will be seen.
            Some(_) => Followed {
                hidden: Vec2::ZERO,
                is_asked: true,
                ..now
            },
            None => now,
        });
    }

    /// What this pass has drawn under this id in the layer of the panel.
    pub(super) fn widget(&self, ctx: &Context, id: Id) -> Option<WidgetRect> {
        let widget = ctx.viewport(|viewport| viewport.this_pass.widgets.get(id).copied());
        widget.filter(|widget| widget.layer_id == self.layer)
    }
}

/// Brings a control into view again that a new layout has hidden, as when the window gets lower. One that the user
/// has scrolled away stays where it is.
fn follow(ui: &Ui, focused: &WidgetRect, view: Rect, last: Option<Followed>) -> Followed {
    let place = with_line(ui, focused.rect);
    let all = ui.min_rect();
    let now = Followed {
        control: focused.id,
        place: place.translate(-all.min.to_vec2()),
        view: view.size(),
        hidden: place.size() - place.intersect(view).size().max(Vec2::ZERO),
        scrolled: view.min - all.min,
        is_asked: last.is_none_or(|last| last.control != focused.id),
    };
    let Some(last) = last.filter(|last| last.control == now.control) else {
        // The application may give a control the focus only after drawing it. Then the control itself could
        // not ask to come into view. Ask here, while we are still inside the scroll area of the panel.
        if now.hidden.max_elem() > NEAR {
            bring_into_view(ui, focused.rect);
            ui.ctx().request_discard("the new focus is out of view");
            ui.ctx().request_repaint();
        }
        return now;
    };
    let is_far = |way: Vec2| way.abs().max_elem() > NEAR;
    let is_moved = is_far(now.place.min - last.place.min) || is_far(now.place.max - last.place.max);
    let is_laid_out_anew = is_moved || is_far(now.view - last.view);
    // egui itself goes back only as far as a content that has got shorter.
    let end = last.scrolled.min((all.size() - view.size()).max(Vec2::ZERO));
    let is_elsewhere = |place: Vec2| is_far(now.scrolled - place);
    let is_by_user = !last.is_asked && is_elsewhere(last.scrolled) && is_elsewhere(end);
    if !is_laid_out_anew || is_by_user || (now.hidden - last.hidden).max_elem() <= NEAR {
        return now;
    }
    bring_into_view(ui, focused.rect);
    // It scrolls only in the next pass, so nobody sees this one.
    ui.ctx()
        .request_discard("the control with the focus is out of view");
    ui.ctx().request_repaint();
    Followed {
        hidden: last.hidden,
        is_asked: true,
        ..now
    }
}

/// Scrolls with the keys that neither the control with the focus nor egui has used. A control of the kit takes a key
/// out of the events when it uses it.
fn scroll_with_keys(ui: &Ui, focused: Id, view: Rect) {
    let ctx = ui.ctx();
    // A text field uses every one of them, and leaves them in the events.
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
