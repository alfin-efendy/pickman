//! Which piece of a row is seen that stands in a frame without room for all of it, as the Buttons of an Input Group.

use egui::accesskit::Action;
use egui::{Context, Id, Rangef, Rect, Ui};

use super::focus::pressed_by_pointer;
use super::kept::{keep, kept};
use super::names::pressed_by_label;
use super::panel::triggers_to;
use super::press::with_line;
use super::scroll_row::in_view;

/// How far the row has moved to its start. It stands at its start as long as none of its Buttons has the focus, moves as
/// far as it takes to show the one that has it, and goes back when the focus has left them.
///
/// Only when all of it is drawn, it is known what has the focus. So a new place counts from the next pass on, and the
/// kit asks for that. Where egui draws only one, it is right in the next frame.
#[derive(Clone, Copy, Default)]
pub(crate) struct RowSight {
    at: f32,
    focused: Option<Id>,
    /// Whether that Button had it itself, and not something in its panel.
    is_on_it: bool,
    /// The pointer has given the Button the focus, and nothing has done so since. The user sees what he presses, so it
    /// stays where it is: the next press in the same place would else meet another one.
    by_pointer: bool,
    /// How wide the frame was.
    room: f32,
}

/// What stands in the row in this pass.
pub(crate) struct RowInFrame<'a> {
    pub frame: Rect,
    /// How much of the row has no room.
    pub over: f32,
    /// How far it was moved in this pass.
    pub at: f32,
    /// Where the Buttons stand that take the focus.
    pub buttons: &'a [(Id, Rect)],
    /// Where the Input stands, with what has to be seen beside it.
    pub input: Option<(Id, Rangef)>,
}

impl RowSight {
    /// How far the row is moved in this pass, when so much of it has no room.
    pub fn at(ctx: &Context, id: Id, over: f32) -> f32 {
        let last = kept::<Self>(ctx, id).unwrap_or_default();
        last.at.min(over).max(0.0)
    }

    /// Behind the row: where it has to stand. When that is somewhere else, nobody sees this pass. Gives how far it will
    /// move.
    pub fn follow(ui: &Ui, id: Id, row: &RowInFrame<'_>) -> f32 {
        let ctx = ui.ctx();
        let last = kept::<Self>(ctx, id).unwrap_or_default();
        let focused = ctx.memory(|memory| memory.focused());
        // The focus may be in the panel that one of them has opened. That panel goes with its trigger.
        let ways = focused.map_or_else(Vec::new, |focused| triggers_to(ctx, focused));
        let is_wanted = |button: Id| focused == Some(button) || ways.contains(&button);
        let button = row.buttons.iter().find(|(button, _)| is_wanted(*button));

        let room = row.frame.width();
        let is_on_it = button.is_some_and(|(button, _)| focused == Some(*button));
        let by_pointer = button.is_some_and(|(button, _)| {
            // Out of its panel, the focus comes back in another way.
            let has_stayed = last.focused == Some(*button) && (last.is_on_it || !is_on_it);
            let is_asked_for = ui.input(|input| input.has_accesskit_action_request(*button, Action::Focus));
            match pressed_by_pointer(ctx, *button) {
                Some(by_pointer) => by_pointer && !pressed_by_label(ctx, *button),
                None => has_stayed && !is_asked_for && last.by_pointer && last.room == room,
            }
        });
        let pixel = 1.0 / ctx.pixels_per_point();
        let show = |from: f32, place: Rangef| in_view(from, place, room, pixel);
        let wanted = if is_held(ui, row.frame) {
            // What is held must not move away.
            row.at
        } else if let Some((_, place)) = button {
            if by_pointer && place.x_range().intersection(row.frame.x_range()).span() > 0.0 {
                row.at
            } else {
                let from_start = row.at - row.frame.left();
                let place = with_line(ui, *place).x_range();
                show(
                    row.at,
                    Rangef::new(place.min + from_start, place.max + from_start),
                )
            }
        } else if let Some((_, place)) = row.input.filter(|(input, _)| focused == Some(*input)) {
            let from_start = row.at - row.frame.left();
            show(0.0, Rangef::new(place.min + from_start, place.max + from_start))
        } else {
            0.0
        };
        let at = wanted.min(row.over).max(0.0);
        if at != row.at {
            ctx.request_discard("a row shows another piece");
            // Where egui draws no second pass, it is right in the next frame.
            ctx.request_repaint();
        }
        let focused = button.map(|(button, _)| *button);
        let now = Self {
            at,
            focused,
            is_on_it,
            by_pointer,
            room,
        };
        keep(ctx, id, now);
        row.at - at
    }
}

/// How many widgets this layer has until now, for `buttons_since`.
pub(crate) fn widgets_until_now(ui: &Ui) -> usize {
    let layer = ui.layer_id();
    ui.ctx()
        .viewport(|viewport| viewport.this_pass.widgets.get_layer(layer).count())
}

/// Those that have been drawn since and take the focus, with their places.
pub(crate) fn buttons_since(ui: &Ui, count: usize) -> Vec<(Id, Rect)> {
    let layer = ui.layer_id();
    ui.ctx().viewport(|viewport| {
        let widgets = viewport.this_pass.widgets.get_layer(layer).skip(count);
        let found = widgets.filter(|widget| widget.enabled && widget.sense.is_focusable());
        found.map(|widget| (widget.id, widget.rect)).collect()
    })
}

/// What the scroll areas around `ui` are asked to show until now, from left to right.
pub(crate) fn asked_to_show(ui: &Ui) -> Option<Rangef> {
    let targets = ui.ctx().viewport(|viewport| viewport.this_pass.scroll_target);
    targets[0].map(|target| target.range)
}

/// Whatever has asked for something in the row since `before`, a control of the kit or egui for its caret: the page
/// shows no more of it than its frame does. The row itself goes by `way` to show the rest.
pub(crate) fn show_only_the_frame(ui: &Ui, before: Option<Rangef>, frame: Rect, way: f32) {
    let asked = asked_to_show(ui).filter(|asked| Some(*asked) != before);
    let targets = ui.ctx().viewport(|viewport| viewport.this_pass.scroll_target);
    if let (Some(range), [Some(across), Some(down)]) = (asked, targets) {
        let [min, max] = [range.min, range.max].map(|at| frame.x_range().clamp(at + way));
        let place = Rect::from_x_y_ranges(min..=max, down.range);
        ui.scroll_to_rect_animation(place, across.align, across.animation);
    }
}

/// Whether the pointer is down and went down in the frame.
fn is_held(ui: &Ui, frame: Rect) -> bool {
    let from_window = ui.ctx().layer_transform_from_global(ui.layer_id());
    let origin = ui.input(|input| {
        let origin = input.pointer.press_origin();
        origin.filter(|_| input.pointer.any_down())
    });
    origin.is_some_and(|at| frame.contains(from_window.map_or(at, |transform| transform * at)))
}
