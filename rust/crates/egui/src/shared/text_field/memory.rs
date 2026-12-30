//! What a text field remembers from one frame to the next.
//!
//! egui keeps the state of a `TextEdit` by its id alone: in all windows, and for as long as the program runs. In it
//! is the undo, with every text as it was typed, a password too. The id of a field that has gone goes to the next
//! one in its place, and an application may give one id in two windows. So the kit keeps the state itself, for
//! one field in one window, and lends it to egui only while the field is drawn.

use core::ptr;

use egui::text::CCursorRange;
use egui::text_edit::TextEditState;
use egui::{Context, Id, Pos2};

use super::super::kept::{keep, kept};
use super::pointer::Press;
use super::typing::{Composition, Step};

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
    /// empty, as the texts of two fields often are. Another password may be that of another account.
    fn is_still(&self, last: &Self, value: &str, left: &str) -> bool {
        let is_same = value == left;
        let has_moved = self.place != last.place;
        self.is_one == last.is_one
            && self.is_password == last.is_password
            && self.name == last.name
            && (!has_moved || !self.is_password && is_same && !value.is_empty())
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
    pub composition: Composition,
    /// How far a field of several lines is scrolled.
    pub scrolled: Scrolled,
    pub press: Option<Press>,
    /// Where the text was drawn when the user pressed the middle button, including any scrolling.
    pub origin: Option<Pos2>,
    /// Since when the caret blinks, in seconds.
    pub caret_since: Option<f64>,
}

/// How far a text is scrolled.
#[derive(Clone, Copy, Default)]
pub(super) struct Scrolled {
    pub offset: f32,
    /// What the next pass has to do once more.
    pub follows: Follows,
    /// How much of the row with the caret was seen. The wheel may have taken it away.
    pub seen: f32,
}

/// What brings the caret back into view.
#[derive(Clone, Copy, Debug, Default, PartialEq, PartialOrd)]
pub(super) enum Follows {
    #[default]
    Nothing,
    /// The field, because its text has other rows.
    Field,
    /// Whatever stands around the field too, because the user has moved the caret.
    Page,
}

impl Memory {
    /// That of the last frame, or a new one for another field.
    pub fn of(ctx: &Context, id: Id, whose: Whose, value: &str) -> Self {
        let mut last = kept::<Self>(ctx, id);
        if let Some(last) = &mut last
            && last.left != value
        {
            // The next letters of the composition must not replace a piece of the new text.
            last.interrupt(ctx);
            if last.whose.is_password {
                // Keep only the position, not a selection or any earlier password.
                let caret = last.edit.cursor.char_range().map(|range| range.primary);
                last.edit = TextEditState::default();
                last.edit.cursor.set_char_range(caret.map(CCursorRange::one));
                // This is the first password in the new history, even if this frame also deletes it.
                value.clone_into(&mut last.left);
            }
        }
        let last = match last {
            Some(last) if whose.is_still(&last.whose, value, &last.left) => return Self { whose, ..last },
            Some(mut last) => {
                last.interrupt(ctx);
                last.composition
            }
            None => Composition::default(),
        };
        Self {
            whose,
            left: value.to_owned(),
            edit: TextEditState::default(),
            composition: last,
            scrolled: Scrolled::default(),
            press: None,
            origin: None,
            caret_since: None,
        }
    }

    /// Leaves the caret where it is.
    pub fn select_nothing(&mut self) {
        let caret = self.edit.cursor.char_range().map(|range| range.primary);
        self.edit.cursor.set_char_range(caret.map(CCursorRange::one));
    }

    /// Ends a composition that the input method has not ended. Its letters stay where they are, and the caret stands
    /// at their end.
    pub fn interrupt(&mut self, ctx: &Context) {
        if self.composition.letters.is_none() {
            return;
        }
        let caret = self.edit.cursor.char_range().map(|range| range.primary);
        // In a state of its own, egui would still take the caret for that of the composition, and not show it.
        let mut edit = TextEditState::default();
        edit.set_undoer(self.edit.undoer());
        edit.cursor.set_char_range(caret.map(CCursorRange::one));
        self.edit = edit;
        self.composition.lose();
        ctx.memory_mut(egui::Memory::interrupt_ime);
    }

    /// The same when its letters are no longer what is selected, as behind a press in the text.
    pub fn end_lost_composition(&mut self, ctx: &Context, value: &str) {
        let selected = self.edit.cursor.char_range();
        let selected = selected.map(|range| range.slice_str(value));
        if selected != self.composition.letters.as_deref() {
            self.interrupt(ctx);
        }
    }

    /// An automatic id and even the same String may belong to another account in the next frame. In that
    /// case undo may shorten a password, but neither undo nor redo may bring back a letter that has gone.
    /// Check each change: an undo and another edit can arrive together.
    pub fn forget_removed_password(&mut self, steps: &[Step]) {
        if !self.whose.is_password {
            return;
        }
        let mut before = self.left.as_str();
        for step in steps {
            if let Step::Change(after) = step {
                if !after.starts_with(before) {
                    self.edit.set_undoer(Default::default());
                    return;
                }
                before = after;
            }
        }
    }

    /// Keeps it for the next frame.
    pub fn stay(mut self, ctx: &Context, id: Id, value: &str) {
        value.clone_into(&mut self.left);
        self.composition.next_frame();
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
            super::super::kept::keep_in_egui::<TextEditState>(ctx, id);
        } else {
            ctx.data_mut(|data| data.remove::<TextEditState>(id));
        }
    }
}
