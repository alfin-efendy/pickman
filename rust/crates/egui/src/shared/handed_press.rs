//! A part whose press is meant for another control: a Label, the label of a Field, and the ground of an Input Group.

use egui::{Context, Id, Rect};

use super::kept::{keep, kept};
use super::names::{press_control, press_control_or};
use super::press::{Press, end_press};

/// The control for which a press on such a part is meant.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub(crate) struct MeantFor {
    pub control: Id,
    /// What the part is called. Where the ids come only from the places, it tells one record from another.
    pub name: Id,
}

/// What a part has stood for in a frame.
#[derive(Clone, Copy)]
struct Stands {
    of: MeantFor,
    /// Whether the control took a press.
    takes: bool,
    /// The control that this one has replaced in that frame. When that one was there as well, this is another record,
    /// and no press goes over from the one to the other.
    after: Option<Id>,
}

/// Each pass of a frame begins with how the frame before has ended.
#[derive(Clone, Copy)]
struct LastStands {
    frame: u64,
    before: Option<Stands>,
    now: Stands,
}

/// A control for which such a part stands.
#[derive(Clone, Copy)]
struct Here {
    frame: u64,
    /// Whether it was there in the frame before too.
    was_here: bool,
}

/// How the last frame has shown this part. The user has pressed what stood there then. It takes nothing when the press
/// was held for a control that has turned out to be another record.
fn before(ctx: &Context, press: &Press) -> Option<Stands> {
    let frame = ctx.cumulative_frame_nr();
    let last = kept::<LastStands>(ctx, press.response.id)?;
    let is_again = last.frame == frame;
    let before = if is_again { last.before } else { Some(last.now) };
    let was_here = |control: Id| {
        let here = kept::<Here>(ctx, control);
        here.is_some_and(|here| here.frame < frame || here.was_here)
    };
    before.map(|before| Stands {
        takes: before.takes && !(press.was_held && before.after.is_some_and(was_here)),
        ..before
    })
}

/// The control that gets a press on this part, as far as the last frame says so. For what has to know it before the
/// control is drawn.
pub(crate) fn stood_for(ctx: &Context, press: &Press) -> Option<Id> {
    let before = before(ctx, press).filter(|before| before.takes);
    before.map(|before| before.of.control)
}

/// Hands the press on, behind the control. `takes` says whether that takes one now.
///
/// - The press belongs to the control for which the part stood when the pointer went down. When a list gets another order
///   while the pointer holds, the press is over. When it does so in the very frame of letting go, the control gets it
///   that the user has seen there.
/// - A control that has taken the place of another one in the same Field or group takes over its press too. The one
///   before has gone then, and the new one was nowhere else.
/// - `is_needed` says whether the control wants to know of the press at all.
pub(crate) fn hand_on(
    ctx: &Context,
    press: &Press,
    of: MeantFor,
    takes: bool,
    is_needed: impl FnOnce(Id) -> bool,
) {
    let part = press.response.id;
    let frame = ctx.cumulative_frame_nr();
    let here = kept::<Here>(ctx, of.control);
    let was_here = here.is_some_and(|here| here.frame < frame || here.was_here);
    keep(ctx, of.control, Here { frame, was_here });

    let before = before(ctx, press);
    let last = before.map(|before| before.of);
    let is_other = last.is_some_and(|last| last.control != of.control);
    let is_called_so = last.is_none_or(|last| last.name == of.name);
    let is_there = |control: Id| kept::<Here>(ctx, control).is_some_and(|here| here.frame == frame);
    let after = last.filter(|_| is_other).map(|last| last.control);
    let replaces = is_other && is_called_so && !was_here && !after.is_some_and(is_there);
    let now = Stands {
        of,
        takes,
        after: after.filter(|_| replaces),
    };
    keep(ctx, part, LastStands { frame, before, now });

    let took = before.is_some_and(|before| before.takes);
    let goes_on = took && takes && if is_other { replaces } else { is_called_so };
    if !goes_on {
        end_press(ctx, part);
    }
    if !press.fires || !took {
        return;
    }
    if let Some(after) = after {
        // Whether that one is still there shows only when all of the frame is drawn.
        press_control_or(ctx, after, (replaces && takes).then_some(of.control));
    } else if goes_on && is_needed(of.control) {
        press_control(ctx, of.control);
    }
}

/// Whether a control takes a press now, when it is drawn already. A group does when one of its entries does.
pub(crate) fn takes_press(ctx: &Context, control: Id) -> bool {
    ctx.viewport(|viewport| {
        let widgets = &viewport.this_pass.widgets;
        widgets.get(control).is_none_or(|control| {
            let is_group = !control.sense.interactive();
            let mut others = widgets.get_layer(control.layer_id).filter(|_| is_group);
            let is_in_it = |rect: Rect| control.rect.intersects(rect);
            let entry = others.find(|one| one.enabled && one.sense.interactive() && is_in_it(one.rect));
            control.enabled && (!is_group || entry.is_some())
        })
    })
}

/// Whether the pointer has pressed a part in this frame that hands its press on to another control, such as the label
/// of a Field: while it holds the part, and when it lets go. That control is drawn `without_pointer` then, or egui
/// would take the focus from it as with every click beside it.
pub(crate) fn hands_on(ctx: &Context, press: &Press) -> bool {
    #[derive(Clone, Copy)]
    struct WasHeld(bool);

    let id = press.response.id;
    let was_held = kept::<WasHeld>(ctx, id).is_some_and(|WasHeld(was_held)| was_held);
    let is_held = press.response.is_pointer_button_down_on();
    keep(ctx, id, WasHeld(is_held));
    was_held || is_held || press.fires
}

/// Draws a control from which the pointer is hidden, or not.
pub(crate) fn without_pointer<R>(ctx: &Context, is_hidden: bool, draw: impl FnOnce() -> R) -> R {
    let hidden = is_hidden.then(|| ctx.input_mut(|input| core::mem::take(&mut input.pointer)));
    let drawn = draw();
    if let Some(pointer) = hidden {
        ctx.input_mut(|input| input.pointer = pointer);
    }
    drawn
}
