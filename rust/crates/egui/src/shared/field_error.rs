//! The error of a Field: when it is a new one, how it enters, and who says it.

use egui::{Context, Id, LayerId};

use super::announce::{Announcement, announce_at_end, will_announce};
use super::focus::has_focus_inside;
use super::kept::{keep, kept};
use super::look::Movement;
use super::panel::is_leaving;

/// Whose error it is.
#[derive(Clone, Copy, Debug)]
pub(crate) struct ErrorOf<'a> {
    /// The place of the Field in the window.
    pub field: Id,
    pub label: &'a str,
    /// The control in it. The memory hangs on that one, because an application may give it an id that stays
    /// the same when the Field gets another place.
    pub control: Id,
    /// The layer in which it is drawn. A panel on its way out says nothing.
    pub layer: LayerId,
}

/// How an error enters, from the look of the component.
#[derive(Clone, Copy, Debug)]
pub(crate) struct ErrorMotion {
    pub opacity: &'static Movement,
    pub y: &'static Movement,
}

/// How much of an error is there in this frame, and where it stands.
#[derive(Clone, Copy, Debug)]
pub(crate) struct ErrorNow {
    pub opacity: f32,
    pub y: f32,
}

/// How a Field stood at the end of a pass.
#[derive(Clone, Default)]
struct Stand {
    error: Option<String>,
    /// How the last error has entered. Each one does so under an id of its own, which stays when the control becomes
    /// another one. There is none for an error with which the Field has come.
    enters: Option<Id>,
    /// Whether the control had the focus.
    has_focus: bool,
    /// Whether it had it until this frame, and now nothing has.
    has_just_left: bool,
    waits: Option<Waits>,
}

/// An error that nobody has said yet.
#[derive(Clone, Copy)]
struct Waits {
    /// The frame in which it came.
    since: u64,
    /// Whether the control had the focus before.
    had_focus: bool,
    /// Whether the focus has come to it with the error. It may be gone again by now.
    has_said_it: bool,
}

/// What a Field remembers. A frame can be drawn several times, and only the last time counts. So each pass begins
/// with how the frame before has ended.
#[derive(Clone)]
struct Last {
    frame: u64,
    pass: u64,
    /// None in the frame in which the Field has come.
    before: Option<Stand>,
    /// The control whose place this one has taken in this frame, with what the Field remembered. When that one turns
    /// out to be there as well, this is another Field, and nothing of it is true.
    after: Option<Id>,
    /// Whether the focus was on the control before this frame.
    had_focus: bool,
    now: Stand,
}

/// Where a Field stood, and with which control. The control may be another one in the next frame.
#[derive(Clone)]
struct Place {
    label: String,
    control: Id,
}

/// In this pass, another control has taken the place of this one.
#[derive(Clone, Copy)]
struct Replaced {
    pass: u64,
}

/// Follows the error of a Field from frame to frame. It is called in each one, also without an error, and behind
/// the control.
///
/// - An error appears when there was none in the last frame. It enters then. Another text of an error that is there
///   already takes its place at once, and one with which the Field comes stands still.
/// - Each new text is said once by itself. When the focus comes to the control in the same moment, only the control
///   says it. Whether it does shows in the next frame: egui brings the focus of a Label and of Shift and Tab only
///   then.
/// - egui shows an application its own answer one frame later. So the focus also comes in the same moment when the
///   application has asked for it in the last frame, behind the Field.
/// - Another control in the same place, with the same label, is in the same Field when the one before has gone. Whether
///   it has shows only at the end of a pass, because a list may still draw it further down. Then egui draws the frame
///   once more. Where it does not, the next frame is right, and nothing was said until then.
/// - In a panel that the user has just closed, it still waits. It is said when the application keeps that open.
pub(crate) fn follow_error(
    ctx: &Context,
    of: ErrorOf<'_>,
    error: Option<&str>,
    motion: ErrorMotion,
) -> ErrorNow {
    will_announce(ctx);
    let id = key(of.control);
    let frame = ctx.cumulative_frame_nr();
    let pass = ctx.cumulative_pass_nr();
    if kept::<Replaced>(ctx, id).is_some_and(|replaced| replaced.pass == pass) {
        ctx.request_discard("a Field has come before another one with the same label");
        ctx.request_repaint();
    }
    let (before, after) = before(ctx, of);

    let is_again = kept::<Last>(ctx, id).filter(|last| last.frame == frame);
    let had_focus = match (&before, is_again) {
        (_, Some(last)) => last.had_focus,
        (Some(before), None) => {
            // Behind the last control of a window, Tab goes back to the first one, and egui does that one frame later.
            // When both are this one, it has never been anywhere else, unless the application brought it back.
            let was_brought = ctx.memory(|memory| memory.had_focus_last_frame(of.control));
            before.has_focus || before.has_just_left && !was_brought
        }
        (None, None) => false,
    };

    let has_focus = has_focus_inside(ctx, of.control);
    let is_nowhere = ctx.memory(|memory| memory.focused().is_none());
    let mut now = Stand {
        error: error.map(str::to_owned),
        has_focus,
        has_just_left: is_nowhere && before.as_ref().is_some_and(|before| before.has_focus),
        ..before.clone().unwrap_or_default()
    };
    if let Some(before) = &before {
        if now.error.is_none() {
            now.waits = None;
        } else if now.error != before.error {
            if before.error.is_none() {
                now.enters = Some(id.with(frame));
            }
            now.waits = Some(Waits {
                since: frame,
                had_focus,
                has_said_it: has_focus && !had_focus,
            });
        }
    }
    let [opacity, y] = ["opacity", "y"].map(|name| now.enters.unwrap_or(id).with(name));
    if before.as_ref().is_some_and(|before| before.enters != now.enters) {
        motion.opacity.begin(ctx, opacity, None);
        motion.y.begin(ctx, y, None);
    }

    if let (Some(waits), Some(text)) = (now.waits, error) {
        if waits.since == frame {
            ctx.request_repaint();
        } else if !is_leaving(ctx, of.layer) {
            now.waits = None;
            // It may also have come at the end of the frame before, and have gone on with this one.
            let was_there = ctx.memory(|memory| memory.had_focus_last_frame(of.control));
            let comes = !waits.had_focus && (has_focus || was_there);
            if !(waits.has_said_it || comes) {
                // Even with a single pass, a message inherited from another control is its own to say if that
                // control is drawn further down the page.
                announce_at_end(ctx, of.layer, text, Announcement::Status, after);
            }
        }
    }

    let last = Last {
        frame,
        pass,
        before,
        after,
        had_focus,
        now,
    };
    keep(ctx, id, last);
    let place = Place {
        label: of.label.to_owned(),
        control: of.control,
    };
    keep(ctx, of.field, place);
    ErrorNow {
        opacity: motion.opacity.between(ctx, opacity, true),
        y: motion.y.between(ctx, y, true),
    }
}

fn key(control: Id) -> Id {
    control.with("error of a field")
}

/// How the last frame has left this Field, and None when it has just come. With the control whose place this one has
/// taken, if it has.
fn before(ctx: &Context, of: ErrorOf<'_>) -> (Option<Stand>, Option<Id>) {
    let frame = ctx.cumulative_frame_nr();
    let pass = ctx.cumulative_pass_nr();
    let last_of = |control: Id| kept::<Last>(ctx, key(control));
    if let Some(last) = last_of(of.control) {
        let is_again = last.frame == frame;
        // The other one was drawn beside it, so both have been two Fields all along.
        let is_another = last
            .after
            .is_some_and(|other| last_of(other).is_some_and(|other| other.frame >= last.frame));
        return match (is_again, is_another) {
            (true, true) => (None, None),
            (true, false) => (last.before, last.after),
            (false, false) => (Some(last.now), None),
            (false, true) => {
                let now = Stand {
                    enters: None,
                    waits: None,
                    ..last.now
                };
                (Some(now), None)
            }
        };
    }
    // Another control in the same Field.
    let place = kept::<Place>(ctx, of.field).filter(|place| place.label == of.label);
    let last = place.and_then(|place| Some((place.control, last_of(place.control)?)));
    let Some((other, last)) = last.filter(|(_, last)| last.pass != pass) else {
        return (None, None);
    };
    keep(ctx, key(other), Replaced { pass });
    let is_again = last.frame == frame;
    let before = if is_again { last.before } else { Some(last.now) };
    // The focus was on that one, and never on this one.
    let before = before.map(|before| Stand {
        has_focus: false,
        has_just_left: false,
        ..before
    });
    (before, Some(other))
}
