//! What the user types: the events as egui gets them, and what came of each.

use core::any::TypeId;
use core::ops::Range;
use std::cell::RefCell;
use std::collections::VecDeque;
use std::sync::Arc;

use egui::accesskit::{ActionData, ActionRequest};
use egui::text::{CCursorRange, CharIndex};
use egui::{Event, Galley, ImeEvent, Key, TextBuffer, Vec2};

/// What the user did.
#[derive(Clone, Debug, PartialEq)]
pub(crate) enum Step {
    /// The text is another one now.
    Change(String),
    /// Enter in a field of one line, and not to end a composition.
    Submit,
}

/// What must happen in the event loop, between two edits.
pub(super) enum Mark {
    Submit,
    /// Put the caret at the middle click before the paste.
    Point(Vec2),
    /// Select the whole text before a screen reader replaces it.
    All,
    /// A press beside the text ends the selection, and leaves the caret where it is.
    Nothing,
}

/// Everything that the user did in one frame, in its order. A slow frame holds several keys.
pub(super) struct Steps {
    text: String,
    marks: VecDeque<Mark>,
    pub galley: Option<Arc<Galley>>,
    pub done: Vec<Step>,
}

impl Steps {
    pub fn new(text: &str) -> Self {
        Self {
            text: text.to_owned(),
            marks: VecDeque::new(),
            galley: None,
            done: Vec::new(),
        }
    }

    pub fn mark(&mut self, mark: Mark) -> Event {
        self.marks.push_back(mark);
        marker()
    }

    /// Notes the text as it stands behind an event.
    pub fn see(&mut self, text: &str) {
        if self.text != text {
            text.clone_into(&mut self.text);
            self.done.push(Step::Change(text.to_owned()));
        }
    }
}

/// The word that an input method composes. egui does not tell whether one is on its way.
#[derive(Clone, Debug, Default)]
pub(super) struct Composition {
    /// Its letters while it goes on. They stand in the text, and are selected there.
    pub letters: Option<String>,
    /// Whether it has ended in this frame, so that the key that ended it may still come.
    pub has_ended: bool,
    /// Its letters were taken away this frame, or the key confirming them is still down.
    pub is_lost: bool,
    /// Whether an Enter that belonged to it is still held.
    holds_enter: bool,
}

impl Composition {
    /// Its key may still come in this frame, or be down already.
    pub fn lose(&mut self) {
        self.letters = None;
        self.has_ended = true;
        self.is_lost = true;
    }

    /// The commit may come in another frame of the same press.
    pub fn next_frame(&mut self) {
        self.has_ended = false;
        self.is_lost &= self.holds_enter;
    }

    /// What an event does with it. Answers whether that is an Enter which chooses or ends the word, and so is no
    /// Enter of the text.
    pub fn takes(&mut self, event: &Event) -> bool {
        match event {
            Event::Ime(ImeEvent::Preedit { text, .. }) if !text.is_empty() => {
                self.letters = Some(text.clone());
                self.has_ended = false;
            }
            Event::Ime(ImeEvent::Preedit { .. } | ImeEvent::Commit(_)) => {
                self.has_ended |= self.letters.take().is_some();
            }
            Event::Key {
                key: Key::Enter,
                pressed: true,
                repeat,
                ..
            } => {
                let has_ended = core::mem::take(&mut self.has_ended);
                let is_held = *repeat && self.holds_enter;
                self.holds_enter = is_held || has_ended || self.letters.is_some();
                return self.holds_enter;
            }
            Event::Key {
                key: Key::Enter,
                pressed: false,
                ..
            } => {
                self.has_ended = false;
                self.holds_enter = false;
                self.is_lost = false;
            }
            // It takes the place of the letters. `Walk::go` of the panels has to say the same.
            Event::Text(text) if matches!(text.as_str(), "\n" | "\r") => (),
            Event::Text(text) | Event::Paste(text) if !text.is_empty() => {
                self.letters = None;
                self.has_ended = false;
            }
            Event::Key { pressed: true, .. } => self.has_ended = false,
            _ => (),
        }
        false
    }
}

/// The text while egui changes it. egui answers only whether a whole frame has changed it.
pub(super) struct Buffer<'a> {
    pub text: &'a mut dyn TextBuffer,
    pub steps: &'a RefCell<Steps>,
}

impl TextBuffer for Buffer<'_> {
    fn is_mutable(&self) -> bool {
        self.text.is_mutable()
    }

    fn as_str(&self) -> &str {
        self.text.as_str()
    }

    fn insert_text(&mut self, text: &str, at: CharIndex) -> usize {
        self.text.insert_text(text, at)
    }

    fn delete_char_range(&mut self, range: Range<CharIndex>) {
        self.text.delete_char_range(range);
    }

    fn delete_surrounding_chars(&mut self, range: CCursorRange, before: usize, after: usize) -> CCursorRange {
        if before == 0 && after == 0 {
            let mut steps = self.steps.borrow_mut();
            return match steps.marks.pop_front() {
                Some(Mark::Submit) => {
                    steps.done.push(Step::Submit);
                    range
                }
                Some(Mark::Point(at)) => steps
                    .galley
                    .as_ref()
                    .map_or(range, |galley| CCursorRange::one(galley.cursor_from_pos(at))),
                Some(Mark::All) => CCursorRange::select_all_str(self.text.as_str()),
                Some(Mark::Nothing) => CCursorRange::one(range.primary),
                None => range,
            };
        }
        self.text.delete_surrounding_chars(range, before, after)
    }

    fn type_id(&self) -> TypeId {
        TypeId::of::<Buffer<'static>>()
    }
}

/// egui goes through the events by itself. This one deletes nothing on either side of the caret,
/// and so a mark reaches the `Buffer` in its turn.
pub(super) fn marker() -> Event {
    Event::Ime(ImeEvent::DeleteSurrounding {
        before_chars: 0,
        after_chars: 0,
    })
}

/// Whether Enter goes down. One that is held presses once, and one with a modifier is a shortcut of the application.
pub(super) fn is_enter(event: &Event) -> bool {
    matches!(
        event,
        Event::Key { key: Key::Enter, pressed: true, repeat: false, modifiers, .. } if modifiers.is_none()
    )
}

/// Whether an event says nothing beside the one behind it. Before most input methods give a word, they empty the
/// text that they compose. Both are one change.
pub(super) fn is_said_by(event: &Event, next: Option<&Event>) -> bool {
    let empties = matches!(event, Event::Ime(ImeEvent::Preedit { text, .. }) if text.is_empty());
    empties && matches!(next, Some(Event::Ime(ImeEvent::Commit(text))) if !text.is_empty())
}

/// Whether an event would change the text, or the selection because of that.
pub(super) fn changes_the_text(event: &Event) -> bool {
    match event {
        Event::Text(_) | Event::Paste(_) | Event::Cut | Event::Ime(_) => true,
        Event::Key {
            key,
            pressed: true,
            modifiers,
            ..
        } => match key {
            Key::Backspace | Key::Delete | Key::Enter => true,
            Key::H | Key::K | Key::U | Key::W => modifiers.ctrl,
            Key::Y | Key::Z => modifiers.command,
            _ => false,
        },
        _ => false,
    }
}

/// The same event for a field of one line, and none for one that is only the end of a line. Each end of a line in a
/// text becomes one space, so that two words do not grow together. egui makes two of `\r\n`, and none of a text that
/// is typed or composed.
pub(super) fn on_one_line(event: &Event) -> Option<Event> {
    let join = |text: &str| text.replace("\r\n", " ").replace(['\r', '\n'], " ");
    // It comes with the key Enter.
    let is_end = |text: &str| matches!(text, "\n" | "\r" | "\r\n");
    Some(match event {
        Event::Text(text) | Event::Ime(ImeEvent::Commit(text) | ImeEvent::Preedit { text, .. })
            if is_end(text) =>
        {
            return None;
        }
        Event::Text(text) => Event::Text(join(text)),
        Event::Paste(text) => Event::Paste(join(text)),
        Event::MiddleClickPaste { pos, text } => Event::MiddleClickPaste {
            pos: *pos,
            text: join(text),
        },
        Event::Ime(ImeEvent::Commit(text)) => Event::Ime(ImeEvent::Commit(join(text))),
        Event::Ime(ImeEvent::Preedit {
            text,
            active_range_chars,
        }) => Event::Ime(ImeEvent::Preedit {
            text: join(text),
            active_range_chars: active_range_chars.clone(),
        }),
        Event::AccessKitActionRequest(
            request @ ActionRequest {
                data: Some(ActionData::Value(text)),
                ..
            },
        ) => {
            let data = Some(ActionData::Value(join(text).into()));
            Event::AccessKitActionRequest(ActionRequest {
                data,
                ..request.clone()
            })
        }
        other => other.clone(),
    })
}
