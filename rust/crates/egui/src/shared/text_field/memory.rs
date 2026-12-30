//! What a text field remembers from one frame to the next.
//!
//! egui keeps the state of a `TextEdit` by its id alone: in all windows, and for as long as the program runs. In it
//! is the undo, with every text as it was typed, a password too. The id of a field that has gone goes to the next
//! one in its place, and an application may give one id in two windows. So the kit keeps the state itself, for
//! one field in one window, and lends it to egui only while the field is drawn.

use core::ptr;

use egui::text_edit::TextEditState;
use egui::{Context, Id};

use super::super::kept::{keep, kept};

/// What tells a field from another one with the same id.
#[derive(Clone, Debug, PartialEq)]
pub(super) struct Whose {
    /// Whether it takes one line, and whether that is a password.
    pub is_one: bool,
    pub is_password: bool,
    /// Its name, where the id comes only from its place in the window.
    pub name: Option<String>,
    /// Where its text stands in memory. An application seldom moves it, and two fields have two texts.
    pub place: usize,
}

impl Whose {
    pub fn place_of(value: &String) -> usize {
        ptr::from_ref(value).addr()
    }

    /// Whether a field is still the one of the last frame, which has left this text.
    ///
    /// A text that stands elsewhere may only have moved, as in a list that grows. Then it is the same, and not
    /// empty, as the texts of two fields often are.
    fn is_still(&self, last: &Self, value: &str, left: &str) -> bool {
        let has_moved = self.place != last.place;
        self.is_one == last.is_one
            && self.is_password == last.is_password
            && self.name == last.name
            && (!has_moved || value == left && !value.is_empty())
    }
}

/// It is gone with the first frame that does not draw the field.
#[derive(Clone)]
pub(super) struct Memory {
    whose: Whose,
    /// The text as the last frame has left it.
    pub left: String,
    /// The caret, the selection and the undo.
    pub edit: TextEditState,
    /// Whether an input method composes a text.
    pub composes: bool,
    /// How far a field of several lines is scrolled.
    pub scrolled: Scrolled,
    /// Since when the caret blinks, in seconds.
    pub caret_since: Option<f64>,
}

/// How far a text is scrolled.
#[derive(Clone, Copy, Default)]
pub(super) struct Scrolled {
    pub offset: f32,
    /// Whether the next pass has to bring the caret into view once more.
    pub follows: bool,
}

impl Memory {
    /// That of the last frame, or a new one for another field.
    pub fn of(ctx: &Context, id: Id, whose: Whose, value: &str) -> Self {
        let last = kept::<Self>(ctx, id);
        if let Some(last) = last
            && whose.is_still(&last.whose, value, &last.left)
        {
            return Self { whose, ..last };
        }
        Self {
            whose,
            left: value.to_owned(),
            edit: TextEditState::default(),
            composes: false,
            scrolled: Scrolled::default(),
            caret_since: None,
        }
    }

    /// Keeps it for the next frame.
    pub fn stay(mut self, ctx: &Context, id: Id, value: &str) {
        value.clone_into(&mut self.left);
        keep(ctx, id, self);
    }

    /// Lets egui have the caret and the undo while it draws the field.
    pub fn lend(&self, ctx: &Context, id: Id) {
        self.edit.clone().store(ctx, id);
    }

    /// Takes them back. With the focus, an empty state stays there: by that `Context::text_edit_focused` tells an
    /// application that somebody types.
    pub fn take_back(&mut self, ctx: &Context, id: Id, edit: TextEditState) {
        self.edit = edit;
        if ctx.memory(|memory| memory.has_focus(id)) {
            TextEditState::default().store(ctx, id);
        } else {
            ctx.data_mut(|data| data.remove::<TextEditState>(id));
        }
    }
}
