//! What reaches the content of a panel in the frame that closes it.

use egui::{Context, Event, FocusDirection, InputState, RawInput};

/// The part of a frame before a panel has closed.
pub(super) struct Until {
    /// The input as the last frame has left it.
    pub before: InputState,
    pub events: Vec<Event>,
    /// How many events come behind it, the one that has closed the panel included, as far as others hear of them.
    pub behind: usize,
}

/// Draws with the input that egui would have if the frame had ended there. So neither a control of the kit nor a
/// widget of egui finds out what came behind, and the rest of the window still gets it.
pub(super) fn draw_until<R>(ctx: &Context, until: Option<Until>, draw: impl FnOnce() -> R) -> R {
    let Some(until) = until else {
        return draw();
    };
    let mut whole = ctx.input(InputState::clone);
    let options = ctx.options(|options| options.input_options);
    let raw = RawInput {
        events: until.events,
        ..whole.raw.clone()
    };
    let mut short = until
        .before
        .begin_pass(raw, true, whole.pixels_per_point, options);
    short.stable_dt = whole.stable_dt;
    // Something may have taken a few of them out by now.
    let mut events = whole.events.clone();
    let behind = events.split_off(events.len().saturating_sub(until.behind));
    short.events = events;
    ctx.input_mut(|input| *input = short);
    // egui moves the focus for a Tab wherever that stands in the frame.
    ctx.memory_mut(|memory| memory.move_focus(FocusDirection::None));
    let drawn = draw();
    whole.events = ctx.input_mut(|input| core::mem::take(&mut input.events));
    whole.events.extend(behind);
    ctx.input_mut(|input| *input = whole);
    drawn
}
