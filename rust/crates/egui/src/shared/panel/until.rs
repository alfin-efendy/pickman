//! What reaches the content of a panel in the frame that closes it.

use egui::{Context, Event, FocusDirection, InputState, RawInput};

/// The part of a frame before a panel has closed.
pub(super) struct Until {
    /// The input as the last frame has left it.
    pub before: InputState,
    pub events: Vec<Event>,
}

/// Draws with the input that egui would have if the frame had ended there. So neither a control of the kit nor a
/// widget of egui finds out what came behind, and the rest of the window still gets it.
pub(super) fn draw_until<R>(ctx: &Context, until: Option<Until>, draw: impl FnOnce() -> R) -> R {
    let Some(until) = until else {
        return draw();
    };
    let mut whole = ctx.input(InputState::clone);
    let options = ctx.options(|options| options.input_options);
    // Keep the events before the close that are still there. Counting from the end loses earlier input when
    // another panel has already cut the frame short or a control has taken a key out of the rest of it.
    let mut before = until.events.iter();
    let mut events = core::mem::take(&mut whole.events);
    let length = events
        .iter()
        .take_while(|event| before.any(|one| one == *event))
        .count();
    let behind = events.split_off(length);
    let raw = RawInput {
        events,
        ..whole.raw.clone()
    };
    let mut short = until
        .before
        .begin_pass(raw, true, whole.pixels_per_point, options);
    short.stable_dt = whole.stable_dt;
    ctx.input_mut(|input| *input = short);
    // egui moves the focus for a Tab wherever that stands in the frame. Keep that movement when the Tab
    // itself leads out, but not for one after the close.
    if !ctx.input(|input| input.events.last().is_some_and(super::is_tab)) {
        ctx.memory_mut(|memory| memory.move_focus(FocusDirection::None));
    }
    let drawn = draw();
    whole.events = ctx.input_mut(|input| core::mem::take(&mut input.events));
    whole.events.extend(behind);
    ctx.input_mut(|input| *input = whole);
    drawn
}
