//! Which piece of a row is seen that stands in a frame without room for all of it, as the Buttons of an Input Group.

use egui::{Context, FocusDirection, Id, Rangef, Rect, Ui};

use super::drawn_late::tab;
use super::focus::{focused_by_key, focused_by_press};
use super::kept::{keep, kept};
use super::panel::triggers_to;
use super::press::{own_place, with_line};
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
    /// The pointer has given the Button the focus. The user sees what he presses, so it stays where it is: the next press
    /// in the same place would else meet another one.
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

    /// Behind the row: where it has to stand. When that is somewhere else, nobody sees this pass.
    pub fn follow(ui: &Ui, id: Id, row: &RowInFrame<'_>) {
        let ctx = ui.ctx();
        let last = kept::<Self>(ctx, id).unwrap_or_default();
        let focused = ctx.memory(|memory| memory.focused());
        // The focus may be in the panel that one of them has opened. That panel goes with its trigger.
        let ways = focused.map_or_else(Vec::new, |focused| triggers_to(ctx, focused));
        let is_wanted = |button: Id| focused == Some(button) || ways.contains(&button);
        let button = row.buttons.iter().find(|(button, _)| is_wanted(*button));

        let room = row.frame.width();
        let by_pointer = button.is_some_and(|(button, _)| {
            if last.focused == Some(*button) {
                last.by_pointer && last.room == room
            } else {
                focused_by_press(ctx, *button) && !focused_by_key(ctx, *button)
            }
        });
        let pixel = 1.0 / ctx.pixels_per_point();
        let show = |from: f32, place: Rangef| in_view(from, place, room, pixel);
        // egui goes back only behind the pass, so until the next frame nobody knows where that leads.
        let goes_back = focused.is_none() && tab(ctx) == Some(FocusDirection::Previous);
        let wanted = if is_held(ui, row.frame) || goes_back {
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
            by_pointer,
            room,
        };
        keep(ctx, id, now);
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
    let found: Vec<_> = ui.ctx().viewport(|viewport| {
        let widgets = viewport.this_pass.widgets.get_layer(layer).skip(count);
        let found = widgets.filter(|widget| widget.enabled && widget.sense.is_focusable());
        found.map(|widget| (widget.id, widget.rect)).collect()
    });
    // The press area of a small one is larger than the Button.
    let place = |(id, area): (Id, Rect)| (id, own_place(ui.ctx(), id).unwrap_or(area));
    found.into_iter().map(place).collect()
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
