//! The error of a Field: when it is a new one, how it enters, and who says it.

use egui::{Context, Id};

use super::announce::{Announcement, announce};
use super::focus::has_focus_inside;
use super::kept::{keep, kept};
use super::look::Movement;

/// Whose error it is.
#[derive(Clone, Copy, Debug)]
pub(crate) struct ErrorOf<'a> {
    /// The place of the Field in the window.
    pub field: Id,
    pub label: &'a str,
    /// The control in it. The memory hangs on that one, because an application may give it an id that stays
    /// the same when the Field gets another place.
    pub control: Id,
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
    /// How often an error has appeared. Each one enters under an id of its own.
    turn: u64,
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
    /// None in the frame in which the Field has come.
    before: Option<Stand>,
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
pub(crate) fn follow_error(
    ctx: &Context,
    of: ErrorOf<'_>,
    error: Option<&str>,
    motion: ErrorMotion,
) -> ErrorNow {
    let key = |control: Id| control.with("error of a field");
    let frame = ctx.cumulative_frame_nr();
    let last = kept::<Last>(ctx, key(of.control)).or_else(|| {
        // Another control in the same Field.
        let place = kept::<Place>(ctx, of.field)?;
        let last = kept::<Last>(ctx, key(place.control)).filter(|_| place.label == of.label)?;
        // The focus was on that one, and never on this one.
        let now = Stand {
            has_focus: false,
            has_just_left: false,
            ..last.now
        };
        Some(Last { now, ..last })
    });
    let is_again = last.as_ref().is_some_and(|last| last.frame == frame);
    let (before, had_focus, earlier) = match last {
        Some(last) if is_again => (last.before, last.had_focus, Some(last.now)),
        Some(Last { now: last, .. }) => {
            // Behind the last control of a window, Tab goes back to the first one, and egui does that one frame later.
            // When both are this one, it has never been anywhere else, unless the application brought it back.
            let was_brought = ctx.memory(|memory| memory.had_focus_last_frame(of.control));
            let had_focus = last.has_focus || last.has_just_left && !was_brought;
            (Some(last), had_focus, None)
        }
        None => (None, false, None),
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
            now.turn += u64::from(before.error.is_none());
            now.waits = Some(Waits {
                since: frame,
                had_focus,
                has_said_it: has_focus && !had_focus,
            });
        }
    }
    let id = key(of.control);
    let [opacity, y] = ["opacity", "y"].map(|name| id.with((name, now.turn)));
    if before.as_ref().is_some_and(|before| before.turn != now.turn) {
        motion.opacity.begin(ctx, opacity, None);
        motion.y.begin(ctx, y, None);
    }

    if let (Some(waits), Some(text)) = (now.waits, error) {
        if waits.since == frame {
            ctx.request_repaint();
        } else {
            now.waits = None;
            // An earlier pass of this frame may have done it already.
            let is_done =
                earlier.is_some_and(|earlier| earlier.waits.is_none() && earlier.error == now.error);
            // It may also have come at the end of the frame before, and have gone on with this one.
            let was_there = ctx.memory(|memory| memory.had_focus_last_frame(of.control));
            let comes = !waits.had_focus && (has_focus || was_there);
            if !(is_done || waits.has_said_it || comes) {
                announce(ctx, text, Announcement::Status);
            }
        }
    }

    keep(
        ctx,
        id,
        Last {
            frame,
            before,
            had_focus,
            now,
        },
    );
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
